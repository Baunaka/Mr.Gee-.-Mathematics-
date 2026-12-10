
"use strict";

// MR. GEE SOLUTIONS - MATHEMATICS NOTES APP

const STORAGE_KEY = "mrGeeMathematicsNotes";

const newNoteBtn = document.getElementById("newNoteBtn");
const noteDialog = document.getElementById("noteDialog");
const noteForm = document.getElementById("noteForm");
const notesGrid = document.getElementById("notesGrid");
const closeDialog = document.getElementById("closeDialog");
const cancelBtn = document.getElementById("cancelBtn");

const gradeFilter = document.getElementById("gradeFilter");
const pathFilter = document.getElementById("pathFilter");
const searchInput = document.getElementById("searchInput");

const fields = {
    id: document.getElementById("noteId"),
    grade: document.getElementById("grade"),
    pathway: document.getElementById("pathway"),
    title: document.getElementById("title"),
    summary: document.getElementById("summary"),
    formulas: document.getElementById("formulas"),
    example: document.getElementById("example"),
    practice: document.getElementById("practice")
};

let notes = [];

try {
    notes = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    if (!Array.isArray(notes)) notes = [];
} catch (error) {
    notes = [];
}

// SAVE NOTES
function saveNotes() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        return true;
    } catch (error) {
        alert("Unable to save notes. Your device storage may be full.");
        return false;
    }
}

// OPEN NEW NOTE
function openNewNote() {
    noteForm.reset();
    fields.id.value = "";
    document.getElementById("dialogTitle").textContent =
        "Create summary note";

    noteDialog.showModal();
    fields.title.focus();
}

newNoteBtn.addEventListener("click", openNewNote);

// CLOSE DIALOG
function closeEditor() {
    noteDialog.close();
}

closeDialog.addEventListener("click", closeEditor);
cancelBtn.addEventListener("click", closeEditor);

// SAVE OR UPDATE NOTE
noteForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const title = fields.title.value.trim();

    if (!title) {
        alert("Please enter a topic or title.");
        fields.title.focus();
        return;
    }

    const note = {
        id: fields.id.value || (
            Date.now().toString() + Math.random().toString(36).slice(2)
        ),
        grade: fields.grade.value,
        pathway: fields.pathway.value,
        title: title,
        summary: fields.summary.value.trim(),
        formulas: fields.formulas.value.trim(),
        example: fields.example.value.trim(),
        practice: fields.practice.value.trim(),
        updated: new Date().toLocaleString()
    };

    const existingIndex = notes.findIndex(
        item => item.id === note.id
    );

    if (existingIndex >= 0) {
        notes[existingIndex] = note;
    } else {
        notes.unshift(note);
    }

    if (saveNotes()) {
        noteDialog.close();
        renderNotes();
    }
});

// CREATE TEXT ELEMENT SAFELY
function addText(parent, tag, value, className = "") {
    const element = document.createElement(tag);
    element.textContent = value || "";
    if (className) element.className = className;
    parent.appendChild(element);
    return element;
}

// RENDER NOTES
function renderNotes() {
    notesGrid.replaceChildren();

    const search = searchInput.value.toLowerCase().trim();
    const selectedGrade = gradeFilter.value;
    const selectedPath = pathFilter.value;

    const filteredNotes = notes.filter(note => {
        const matchesGrade =
            selectedGrade === "all" ||
            note.grade === selectedGrade;

        const matchesPath =
            selectedPath === "all" ||
            note.pathway === selectedPath;

        const searchable = [
            note.title,
            note.summary,
            note.formulas,
            note.example,
            note.practice
        ].join(" ").toLowerCase();

        const matchesSearch = searchable.includes(search);

        return matchesGrade && matchesPath && matchesSearch;
    });

    if (filteredNotes.length === 0) {
        addText(
            notesGrid,
            "p",
            "No notes found. Tap Create Note to add your first mathematics note.",
            "muted"
        );
        return;
    }

    filteredNotes.forEach(note => {
        const card = document.createElement("article");
        card.className = "note-card";

        addText(card, "p", note.grade + " • " + note.pathway, "eyebrow");
        addText(card, "h3", note.title);
        addText(card, "p", note.summary, "muted");

        if (note.formulas) {
            addText(card, "h4", "Important formulas");
            addText(card, "p", note.formulas);
        }

        if (note.example) {
            addText(card, "h4", "Worked example and solution");
            addText(card, "p", note.example);
        }

        if (note.practice) {
            addText(card, "h4", "Practice questions");
            addText(card, "p", note.practice);
        }

        addText(card, "small", "Updated: " + (note.updated || ""));

        const actions = document.createElement("div");
        actions.className = "note-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "outline";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => editNote(note.id));

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "outline";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", () => deleteNote(note.id));

        const printBtn = document.createElement("button");
        printBtn.type = "button";
        printBtn.className = "primary";
        printBtn.textContent = "Print / PDF";
        printBtn.addEventListener("click", () => printNote(note));

        actions.append(editBtn, deleteBtn, printBtn);
        card.appendChild(actions);

        notesGrid.appendChild(card);
    });
}

// EDIT NOTE
function editNote(id) {
    const note = notes.find(item => item.id === id);
    if (!note) return;

    fields.id.value = note.id;
    fields.grade.value = note.grade;
    fields.pathway.value = note.pathway;
    fields.title.value = note.title;
    fields.summary.value = note.summary;
    fields.formulas.value = note.formulas;
    fields.example.value = note.example;
    fields.practice.value = note.practice;

    document.getElementById("dialogTitle").textContent =
        "Edit summary note";

    noteDialog.showModal();
}

// DELETE NOTE
function deleteNote(id) {
    const confirmed = confirm(
        "Are you sure you want to delete this mathematics note?"
    );

    if (!confirmed) return;

    const oldNotes = notes;
    notes = notes.filter(note => note.id !== id);

    if (!saveNotes()) {
        notes = oldNotes;
        return;
    }

    renderNotes();
}

// PRINT NOTE
function printNote(note) {
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        alert("Please allow pop-ups to print your note.");
        return;
    }

    const escapeHTML = value => String(value || "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );

    printWindow.document.write(`
        <!doctype html>
        <html>
        <head>
            <title>${escapeHTML(note.title)}</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 800px;
                    margin: 40px auto;
                    line-height: 1.7;
                    padding: 20px;
                }
                h1, h2 { color: #102c50; }
                pre {
                    white-space: pre-wrap;
                    font-family: Arial, sans-serif;
                }
            </style>
        </head>
        <body>
            <h1>MR. GEE SOLUTIONS</h1>
            <h2>${escapeHTML(note.title)}</h2>
            <p>${escapeHTML(note.grade)} - ${escapeHTML(note.pathway)}</p>
            <h3>Short Summary</h3>
            <pre>${escapeHTML(note.summary)}</pre>
            <h3>Important Formulas</h3>
            <pre>${escapeHTML(note.formulas)}</pre>
            <h3>Worked Example and Solution</h3>
            <pre>${escapeHTML(note.example)}</pre>
            <h3>Practice Questions</h3>
            <pre>${escapeHTML(note.practice)}</pre>
            <hr>
            <p>© Mr. Gee Solutions</p>
        </body>
        </html>
    `);

    printWindow.document.close();
    printWindow.onload = () => printWindow.print();
}

// SEARCH AND FILTER
searchInput.addEventListener("input", renderNotes);
gradeFilter.addEventListener("change", renderNotes);
pathFilter.addEventListener("change", renderNotes);

// INITIALISE APPLICATION
renderNotes();

console.log("Mr. Gee Solutions Mathematics App is ready!");
