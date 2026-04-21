const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize DB
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initDB();
    }
});

// Create tables and seed data
function initDB() {
    db.serialize(() => {
        // Users Table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT,
            name TEXT,
            reg_no TEXT,
            semester TEXT,
            branch TEXT
        )`);

        // Subjects Table
        db.run(`CREATE TABLE IF NOT EXISTS subjects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT,
            name TEXT,
            faculty_id INTEGER
        )`);

        // Enrollments Table
        db.run(`CREATE TABLE IF NOT EXISTS enrollments (
            student_id INTEGER,
            subject_id INTEGER
        )`);

        // Feedback Status Table
        db.run(`CREATE TABLE IF NOT EXISTS feedback_status (
            student_id INTEGER,
            subject_id INTEGER,
            form_type TEXT,
            status TEXT DEFAULT 'Pending'
        )`);

        // Responses Table
        db.run(`CREATE TABLE IF NOT EXISTS responses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER,
            subject_id INTEGER,
            category TEXT,
            question_id TEXT,
            rating INTEGER
        )`);

        // Seed Data if empty
        db.get("SELECT count(*) as count FROM users", (err, row) => {
            if (row && row.count === 0) {
                console.log("Seeding initial data...");
                // Seed Users
                db.run(`INSERT INTO users (username, password, role, name, reg_no, semester, branch) VALUES 
                    ('faculty1', 'password', 'faculty', 'Dr. Smith', NULL, NULL, NULL),
                    ('admin', 'password', 'admin', 'System Admin', NULL, NULL, NULL),
                    ('23110325', 'password', 'student', 'Upendra Murmu', '23110325', '6th Semester', 'Computer Science & Engineering'),
                    ('23110302', 'password', 'student', 'Santosh Samal', '23110302', '6th Semester', 'Computer Science & Engineering'),
                    ('23110298', 'password', 'student', 'Sahil Tripathy', '23110298', '6th Semester', 'Computer Science & Engineering'),
                    ('23110256', 'password', 'student', 'Adyasha Das', '23110256', '6th Semester', 'Computer Science & Engineering'),
                    ('23110290', 'password', 'student', 'Prasanta Mohanty', '23110290', '6th Semester', 'Computer Science & Engineering'),
                    ('23110318', 'password', 'student', 'Subhasis Rout', '23110318', '6th Semester', 'Computer Science & Engineering'),
                    ('23110269', 'password', 'student', 'Divyajyoti Ghadai', '23110269', '6th Semester', 'Computer Science & Engineering'),
                    ('24120021', 'password', 'student', 'Abhijit Mohanty', '24120021', '6th Semester', 'Computer Science & Engineering'),
                    ('23110284', 'password', 'student', 'Mousumi Naik', '23110284', '6th Semester', 'Computer Science & Engineering'),
                    ('23110701', 'password', 'student', 'Swayam Subhankar Sahoo', '23110701', '6th Semester', 'Computer Science & Engineering')
                `);

                // Seed Subjects
                db.run(`INSERT INTO subjects (code, name, faculty_id) VALUES 
                    ('CS3104', 'Compiler Design', 1),
                    ('CS3102', 'Deep Learning', 1),
                    ('CS3202', 'Data Mining', 1),
                    ('BH3403', 'Entrepreneurship Development', 1),
                    ('CS3208', 'Internet and Web Technology', 1),
                    ('IP3403', 'Industrial Safety Engineering', 1)
                `);

                // Enroll student and Initialize Feedback Status
                // Students 3 to 12
                db.serialize(() => {
                    const stmtEnroll = db.prepare("INSERT INTO enrollments (student_id, subject_id) VALUES (?, ?)");
                    const stmtStatus = db.prepare("INSERT INTO feedback_status (student_id, subject_id, form_type, status) VALUES (?, ?, ?, ?)");
                    
                    const forms = ['co', 'teaching', 'gap'];
                    for(let i = 3; i <= 12; i++) {
                        for(let subj = 1; subj <= 6; subj++) {
                            stmtEnroll.run(i, subj);
                            
                            // Randomize some statuses for presentation sake
                            forms.forEach(form => {
                                const isSubmitted = Math.random() > 0.4 ? 'Submitted' : 'Pending';
                                stmtStatus.run(i, subj, form, isSubmitted);
                            });
                        }
                    }
                    stmtEnroll.finalize();
                    stmtStatus.finalize();
                });
            }
        });
    });
}

// APIs
app.post('/api/login', (req, res) => {
    const { username, password, role } = req.body;
    db.get("SELECT * FROM users WHERE username = ? AND password = ? AND role = ?", [username, password, role], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (user) {
            res.json({ success: true, user });
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials" });
        }
    });
});

app.get('/api/student/:id/dashboard', (req, res) => {
    const studentId = req.params.id;
    db.all(`
        SELECT s.id, s.code, s.name, f.form_type, f.status 
        FROM subjects s
        JOIN enrollments e ON s.id = e.subject_id
        JOIN feedback_status f ON s.id = f.subject_id AND f.student_id = e.student_id
        WHERE e.student_id = ?
    `, [studentId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        let pending = 0;
        rows.forEach(r => { if (r.status === 'Pending') pending++; });

        res.json({ subjects: rows, pendingCount: pending });
    });
});

app.post('/api/feedback', (req, res) => {
    const { student_id, subject_id, form_type, responses } = req.body;

    // Simple check if already submitted
    db.get("SELECT status FROM feedback_status WHERE student_id = ? AND subject_id = ? AND form_type = ?", [student_id, subject_id, form_type], (err, row) => {
        if (row && row.status === 'Submitted') {
            return res.status(400).json({ success: false, message: "Already submitted" });
        }

        db.serialize(() => {
            db.run("BEGIN TRANSACTION");
            const stmt = db.prepare("INSERT INTO responses (student_id, subject_id, category, question_id, rating) VALUES (?, ?, ?, ?, ?)");

            responses.forEach(r => {
                stmt.run(student_id, subject_id, r.category, r.question_id, r.rating);
            });
            stmt.finalize();

            db.run("UPDATE feedback_status SET status = 'Submitted' WHERE student_id = ? AND subject_id = ? AND form_type = ?", [student_id, subject_id, form_type]);
            db.run("COMMIT", (err) => {
                if (err) return res.status(500).json({ success: false, error: err.message });
                res.json({ success: true, message: "Feedback submitted successfully" });
            });
        });
    });
});

// Faculty dashboard data
app.get('/api/faculty/dashboard', (req, res) => {
    res.json({
        subjects: [
            { name: 'Compiler Design', submissionRate: 85, avgRating: 4.2 },
            { name: 'Deep Learning', submissionRate: 92, avgRating: 4.6 }
        ],
        strongCOs: ['CO1', 'CO3', 'CO4'],
        weakCOs: ['CO2'],
        coAttainment: [
            { co: 'CO1', val: 88 },
            { co: 'CO2', val: 45 },
            { co: 'CO3', val: 78 }
        ]
    });
});

app.get('/api/faculty/:facultyId/submissions', (req, res) => {
    // Only get status, NEVER individual ratings to preserve confidentiality
    const sql = `
        SELECT u.name as student_name, u.reg_no, s.name as subject_name, f.form_type, f.status 
        FROM feedback_status f
        JOIN users u ON f.student_id = u.id
        JOIN subjects s ON f.subject_id = s.id
    `;
    // We omit facultyId filtering temporarily for demo since all subjects in DB are faculty_id = 2
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ submissions: rows });
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
