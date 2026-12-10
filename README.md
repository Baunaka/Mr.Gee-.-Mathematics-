# Mr. Gee Solutions — Professional MVP

A responsive web application starter for PNG secondary students (Grades 9–12), with accounts, one-device registration, admin-managed subscriptions, manual payment verification, subject catalogue, interactive revision, automatic objective marking, and worked explanations.

## Included
- Responsive web interface for Android phones, tablets and PC browsers.
- Student registration/login and server-side sessions.
- One registered device per account. A new device is blocked until an administrator resets the device registration.
- Grade 9–12 subject catalogue with grade-appropriate subject groupings.
- Lessons and practice-question data stored in PostgreSQL.
- Multiple-choice and exact/numeric answer auto-marking with worked explanations.
- Timed quiz interface and student attempt history.
- K30 monthly / K150 annual subscription plans.
- Student payment requests with a transaction reference; admin must verify receipt before approval.
- Admin dashboard to approve/reject payments, reset devices, and publish lessons/questions.
- Optional AI note-generation endpoint when an API key is configured.

## Important limitations before public launch
This is a tested starter/MVP foundation, not a fully audited commercial education service. The catalogue is a broad curriculum starting point; check every grade, subject, elective and syllabus against current PNG Department of Education documents before publishing. The project does not include a complete authored lesson bank or exam bank. Questions and answer keys need teacher review. Free-text essays and complex working need human marking; automatic marking is intended for objective/numeric questions only.

There is no direct BSP or mobile-money gateway integration. Payment submission is a request workflow only. Configure accurate merchant payment instructions only after an approved merchant arrangement is established, and manually confirm money has arrived before unlocking a student. A responsible adult should oversee merchant accounts, payment handling, student privacy, and legal/compliance decisions.

Device locking reduces casual account sharing but cannot prevent screenshots, copied notes, or determined device spoofing. Browser fingerprint/device tokens are not perfect hardware identity. The student should be informed about device registration and the support/reset process.

## Deploy to Render
1. Create a new **private** GitHub repository.
2. Upload the contents of this folder, preserving the `public` folder.
3. In Render, choose **New + → Blueprint**, connect the repository, and review the services and current prices.
4. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `BUSINESS_PAYMENT_INSTRUCTIONS` in the Render environment. Use a long unique admin password. Keep secrets private.
5. Deploy. Open the service URL and test with a student account before real use.
6. Configure payment instructions only after the adult responsible for the business has confirmed the correct approved payment process.

## Admin
The first admin account is seeded from `ADMIN_EMAIL` and `ADMIN_PASSWORD` on server start if that email does not already exist. If you change the environment password later, it does not automatically overwrite an existing account password. Use a unique email and strong password.

## Local development
- Install Node.js 20+
- Create a PostgreSQL database
- Copy `.env.example` to `.env` and fill values
- Run `npm install`
- Run `npm start`
- Open `http://localhost:3000`

## Privacy and security
Use HTTPS in production (Render provides it), never commit `.env`, collect only necessary student data, publish a privacy notice and terms, provide a guardian contact process where appropriate, and have the service security-reviewed before accepting payments or minors' data.
