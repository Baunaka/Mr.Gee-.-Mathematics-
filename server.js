require("dotenv").config();
const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const path = require("path");

const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false });
const PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "300kb" }));
app.use(express.urlencoded({ extended: false }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 250 }));
app.use(session({
  store: new PgSession({ pool, tableName: "session" }),
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

const curriculum = {
  "9": ["English","Mathematics","Science","Social Science","Business Studies","Personal Development","Character and Social Development","Christian and Citizenship Values Education","Arts","Agriculture","Physical Education","Communication Technology","Computer Technology","Construction Technology","Food Technology","Textile Technology"],
  "10": ["English","Mathematics","Science","Social Science","Business Studies","Personal Development","Character and Social Development","Christian and Citizenship Values Education","Arts","Agriculture","Physical Education","Communication Technology","Computer Technology","Construction Technology","Food Technology","Textile Technology"],
  "11": ["English","General Mathematics","Advanced Mathematics","Physics","Chemistry","Biology","Geology","Economics","History","Geography","Environmental Studies","Business Studies","Accounting","Legal Studies","Agriculture","Arts","Personal Development","Character and Social Development","Christian and Citizenship Values Education","Physical Education","Information and Communication Technology","Industrial Arts"],
  "12": ["English","General Mathematics","Advanced Mathematics","Physics","Chemistry","Biology","Geology","Economics","History","Geography","Environmental Studies","Business Studies","Accounting","Legal Studies","Agriculture","Arts","Personal Development","Character and Social Development","Christian and Citizenship Values Education","Physical Education","Information and Communication Technology","Industrial Arts"]
};

const asyncHandler = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const cleanEmail = s => String(s || "").trim().toLowerCase();
const hashDevice = token => crypto.createHash("sha256").update(String(token)).digest("hex");
async function requireAuth(req,res,next){
  if(!req.session.user) return res.status(401).json({error:"Please log in."});
  if(req.session.user.role==="student"){
    try{
      const r=await pool.query("SELECT device_hash FROM users WHERE id=$1",[req.session.user.id]);
      const current=r.rows[0]?.device_hash;
      if(!current || !req.session.deviceToken || current!==hashDevice(req.session.deviceToken)){
        return req.session.destroy(()=>res.status(403).json({error:"This session is no longer authorised for the registered device. Please log in again or contact the administrator."}));
      }
    }catch(e){ return next(e); }
  }
  next();
}
function requireAdmin(req,res,next){ if(!req.session.user || req.session.user.role!=="admin") return res.status(403).json({error:"Administrator access required."}); next(); }
async function hasPremium(userId){
  const q = await pool.query("SELECT 1 FROM subscriptions WHERE user_id=$1 AND status='active' AND ends_at > NOW() LIMIT 1",[userId]);
  return q.rowCount > 0;
}
async function requirePremium(req,res,next){ if(!(await hasPremium(req.session.user.id))) return res.status(403).json({error:"An active subscription is required."}); next(); }

async function init(){
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
      device_hash TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS payment_requests (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      plan TEXT NOT NULL CHECK(plan IN ('monthly','annual')), amount INTEGER NOT NULL,
      method TEXT NOT NULL CHECK(method IN ('BSP','Mobile Money')),
      transaction_ref TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      plan TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
      starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ends_at TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lessons (
      id SERIAL PRIMARY KEY, grade TEXT NOT NULL, subject TEXT NOT NULL,
      title TEXT NOT NULL, topic TEXT NOT NULL, body TEXT NOT NULL,
      is_premium BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS questions (
      id SERIAL PRIMARY KEY, grade TEXT NOT NULL, subject TEXT NOT NULL, topic TEXT NOT NULL,
      prompt TEXT NOT NULL, question_type TEXT NOT NULL DEFAULT 'mcq',
      options JSONB NOT NULL DEFAULT '[]'::jsonb, answer TEXT NOT NULL,
      explanation TEXT NOT NULL, marks INTEGER NOT NULL DEFAULT 1,
      is_premium BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      question_id INTEGER REFERENCES questions(id) ON DELETE CASCADE,
      submitted_answer TEXT NOT NULL, is_correct BOOLEAN NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS device_events (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      event TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  const email = cleanEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if(email && password){
    const existing = await pool.query("SELECT id FROM users WHERE email=$1",[email]);
    if(!existing.rowCount){
      const h = await bcrypt.hash(password,12);
      await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin')",["Administrator",email,h]);
    }
  }
}

app.get("/api/config",(req,res)=>res.json({curriculum,monthlyPrice:30,annualPrice:150,paymentInstructions:process.env.BUSINESS_PAYMENT_INSTRUCTIONS || "Payment instructions will be provided by the administrator."}));
app.post("/api/register",rateLimit({windowMs:60*60*1000,limit:8}),asyncHandler(async(req,res)=>{
  const name=String(req.body.name||"").trim(), email=cleanEmail(req.body.email), password=String(req.body.password||"");
  if(name.length<2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length<10) return res.status(400).json({error:"Enter your name, a valid email and a password of at least 10 characters."});
  const h=await bcrypt.hash(password,12);
  try{
    const device=String(req.body.deviceToken||"");
    if(device.length<20) return res.status(400).json({error:"Device registration could not be completed. Please refresh and try again."});
    const r=await pool.query("INSERT INTO users(name,email,password_hash,device_hash) VALUES($1,$2,$3,$4) RETURNING id,name,email,role",[name,email,h,hashDevice(device)]);
    req.session.user=r.rows[0]; req.session.deviceToken=device; res.json({user:r.rows[0]});
  }catch(e){ if(e.code==="23505") return res.status(409).json({error:"That email is already registered."}); throw e; }
}));
app.post("/api/login",rateLimit({windowMs:15*60*1000,limit:12}),asyncHandler(async(req,res)=>{
  const email=cleanEmail(req.body.email), password=String(req.body.password||"");
  const r=await pool.query("SELECT * FROM users WHERE email=$1",[email]);
  if(!r.rowCount || !(await bcrypt.compare(password,r.rows[0].password_hash))) return res.status(401).json({error:"Email or password is incorrect."});
  const u=r.rows[0];
  if(u.role==="student"){
    let device=String(req.body.deviceToken||"");
    if(!device){ device=crypto.randomBytes(32).toString("hex"); }
    const dh=hashDevice(device);
    if(u.device_hash && u.device_hash!==dh){
      await pool.query("INSERT INTO device_events(user_id,event) VALUES($1,'Blocked login from another device')",[u.id]);
      return res.status(403).json({error:"This account is registered to another device. Contact the administrator to request a device reset."});
    }
    if(!u.device_hash) await pool.query("UPDATE users SET device_hash=$1 WHERE id=$2",[dh,u.id]);
    req.session.deviceToken=device;
  }
  req.session.user={id:u.id,name:u.name,email:u.email,role:u.role};
  res.json({user:req.session.user});
}));
app.post("/api/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me",requireAuth,asyncHandler(async(req,res)=>{
  const premium=await hasPremium(req.session.user.id);
  res.json({user:req.session.user,premium});
}));
app.get("/api/lessons",requireAuth,asyncHandler(async(req,res)=>{
  const premium=await hasPremium(req.session.user.id);
  const r=await pool.query("SELECT id,grade,subject,title,topic,body,is_premium FROM lessons WHERE is_premium=false OR $1=true ORDER BY grade,subject,title",[premium]);
  res.json({lessons:r.rows});
}));
app.get("/api/questions",requireAuth,asyncHandler(async(req,res)=>{
  const premium=await hasPremium(req.session.user.id);
  const {grade,subject,topic}=req.query;
  const r=await pool.query("SELECT id,grade,subject,topic,prompt,question_type,options,marks FROM questions WHERE (is_premium=false OR $1=true) AND ($2::text IS NULL OR grade=$2) AND ($3::text IS NULL OR subject=$3) AND ($4::text IS NULL OR topic=$4) ORDER BY id",[premium,grade||null,subject||null,topic||null]);
  res.json({questions:r.rows});
}));
app.post("/api/answer",requireAuth,asyncHandler(async(req,res)=>{
  const id=Number(req.body.questionId), answer=String(req.body.answer??"").trim();
  const q=await pool.query("SELECT * FROM questions WHERE id=$1",[id]);
  if(!q.rowCount) return res.status(404).json({error:"Question not found."});
  const item=q.rows[0];
  if(item.is_premium && !(await hasPremium(req.session.user.id))) return res.status(403).json({error:"An active subscription is required."});
  const normalise=s=>String(s).trim().toLowerCase().replace(/\\s+/g,"");
  const correct=normalise(answer)===normalise(item.answer);
  await pool.query("INSERT INTO attempts(user_id,question_id,submitted_answer,is_correct) VALUES($1,$2,$3,$4)",[req.session.user.id,id,answer,correct]);
  res.json({correct,correctAnswer:item.answer,explanation:item.explanation,marks:correct?item.marks:0,totalMarks:item.marks});
}));
app.get("/api/results",requireAuth,asyncHandler(async(req,res)=>{
  const r=await pool.query("SELECT a.id,a.submitted_answer,a.is_correct,a.created_at,q.prompt,q.subject,q.grade,q.topic,q.marks FROM attempts a JOIN questions q ON q.id=a.question_id WHERE a.user_id=$1 ORDER BY a.created_at DESC LIMIT 100",[req.session.user.id]);
  res.json({attempts:r.rows});
}));
app.post("/api/payment-request",requireAuth,asyncHandler(async(req,res)=>{
  const plan=req.body.plan, method=req.body.method, ref=String(req.body.transactionRef||"").trim();
  const amount=plan==="monthly"?30:plan==="annual"?150:0;
  if(!amount || !["BSP","Mobile Money"].includes(method) || ref.length<3 || ref.length>100) return res.status(400).json({error:"Choose a plan and payment method, then enter a valid transaction reference."});
  const r=await pool.query("INSERT INTO payment_requests(user_id,plan,amount,method,transaction_ref) VALUES($1,$2,$3,$4,$5) RETURNING id,status,amount,plan",[req.session.user.id,plan,amount,method,ref]);
  res.json({request:r.rows[0],message:"Payment request submitted. Premium access starts only after administrator verification."});
}));
app.get("/api/admin/overview",requireAdmin,asyncHandler(async(req,res)=>{
  const [users,payments,lessons,questions]=await Promise.all([
    pool.query("SELECT id,name,email,created_at,device_hash IS NOT NULL AS device_registered FROM users WHERE role='student' ORDER BY id DESC LIMIT 200"),
    pool.query("SELECT p.*,u.name,u.email FROM payment_requests p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 200"),
    pool.query("SELECT * FROM lessons ORDER BY id DESC LIMIT 100"),
    pool.query("SELECT id,grade,subject,topic,prompt,question_type,marks,is_premium FROM questions ORDER BY id DESC LIMIT 100")
  ]);
  res.json({users:users.rows,payments:payments.rows,lessons:lessons.rows,questions:questions.rows});
}));
app.post("/api/admin/payment/:id",requireAdmin,asyncHandler(async(req,res)=>{
  const id=Number(req.params.id), action=req.body.action;
  if(!["approve","reject"].includes(action)) return res.status(400).json({error:"Invalid action."});
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const p=await client.query("SELECT * FROM payment_requests WHERE id=$1 FOR UPDATE",[id]);
    if(!p.rowCount || p.rows[0].status!=="pending"){await client.query("ROLLBACK");return res.status(409).json({error:"Payment request is not pending."});}
    const item=p.rows[0];
    await client.query("UPDATE payment_requests SET status=$1,reviewed_at=NOW() WHERE id=$2",[action==="approve"?"approved":"rejected",id]);
    if(action==="approve"){
      const days=item.plan==="monthly"?30:365;
      await client.query("UPDATE subscriptions SET status='expired' WHERE user_id=$1 AND status='active'",[item.user_id]);
      await client.query("INSERT INTO subscriptions(user_id,plan,ends_at) VALUES($1,$2,NOW()+($3 || ' days')::interval)",[item.user_id,item.plan,days]);
    }
    await client.query("COMMIT");res.json({ok:true});
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
}));
app.post("/api/admin/device-reset/:id",requireAdmin,asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  await pool.query("UPDATE users SET device_hash=NULL WHERE id=$1 AND role='student'",[id]);
  await pool.query("INSERT INTO device_events(user_id,event) VALUES($1,'Administrator reset registered device')",[id]);
  res.json({ok:true,message:"Device registration reset. The student can register their next device at login."});
}));
app.post("/api/admin/lessons",requireAdmin,asyncHandler(async(req,res)=>{
  const {grade,subject,title,topic,body,isPremium=true}=req.body;
  if(!curriculum[grade]?.includes(subject) || !title || !topic || !body) return res.status(400).json({error:"Choose a listed grade and subject, and provide title, topic and lesson content."});
  const r=await pool.query("INSERT INTO lessons(grade,subject,title,topic,body,is_premium) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[grade,subject,String(title).slice(0,180),String(topic).slice(0,180),String(body).slice(0,30000),!!isPremium]);
  res.json({lesson:r.rows[0]});
}));
app.post("/api/admin/questions",requireAdmin,asyncHandler(async(req,res)=>{
  const {grade,subject,topic,prompt,questionType="mcq",options=[],answer,explanation,marks=1,isPremium=true}=req.body;
  if(!curriculum[grade]?.includes(subject) || !topic || !prompt || answer===undefined || !explanation) return res.status(400).json({error:"Choose a valid grade and subject and complete all question fields."});
  const r=await pool.query("INSERT INTO questions(grade,subject,topic,prompt,question_type,options,answer,explanation,marks,is_premium) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",[grade,subject,String(topic),String(prompt),questionType,JSON.stringify(Array.isArray(options)?options:[]),String(answer),String(explanation),Math.max(1,Math.min(100,Number(marks)||1)),!!isPremium]);
  res.json({id:r.rows[0].id});
}));
app.post("/api/ai/notes",requireAuth,requirePremium,asyncHandler(async(req,res)=>{
  if(!process.env.OPENAI_API_KEY) return res.status(503).json({error:"AI notes are not configured yet. An administrator must add the AI service key."});
  const {grade,subject,topic}=req.body;
  if(!curriculum[String(grade)]?.includes(subject) || !topic) return res.status(400).json({error:"Select a valid grade, subject and topic."});
  const response=await fetch("https://api.openai.com/v1/chat/completions",{
    method:"POST",headers:{"Authorization":`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},
    body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4o-mini",messages:[
      {role:"system",content:"You are a careful PNG secondary-school teacher. Produce original, age-appropriate study notes aligned to the supplied grade and subject. Do not claim the content is an official exam paper. Include learning objectives, clear explanations, key terms, worked examples where suitable, a short recap, and 5 practice questions with answers and explanations. Flag uncertainty and encourage checking against the current official syllabus."},
      {role:"user",content:`Grade ${grade}, subject ${subject}, topic: ${String(topic).slice(0,250)}. Create useful revision notes.`}
    ],temperature:0.4})
  });
  const data=await response.json();
  if(!response.ok) return res.status(502).json({error:"AI service could not generate notes right now."});
  res.json({notes:data.choices?.[0]?.message?.content||"No notes returned."});
}));
app.use(express.static(path.join(__dirname,"public")));
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:"Something went wrong. Please try again."});});
init().then(()=>app.listen(PORT,()=>console.log(`Mr. Gee Solutions running on ${PORT}`))).catch(e=>{console.error("Startup failed",e);process.exit(1);});
