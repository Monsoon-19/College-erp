const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const cors = require('cors');
const xlsx = require('xlsx');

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
                    ('23110325', 'password', 'student', 'UPENDRA MURMU', '23110325', '6th Semester', 'Computer Science & Engineering'),
                    ('faculty1', 'password', 'faculty', 'Dr. Smith', NULL, NULL, NULL),
                    ('admin', 'password', 'admin', 'System Admin', NULL, NULL, NULL),
                    ('23110326', 'password', 'student', 'Aman Sharma', '23110326', '6th Semester', 'Computer Science & Engineering'),
                    ('23110327', 'password', 'student', 'Priya Das', '23110327', '6th Semester', 'Computer Science & Engineering')
                `);

                // Seed Subjects
                db.run(`INSERT INTO subjects (code, name, faculty_id) VALUES 
                    ('CS3104', 'Compiler Design', 2),
                    ('CS3102', 'Deep Learning', 3),
                    ('CS3202', 'Data Mining', 3),
                    ('BH3403', 'Entrepreneurship Development', 3),
                    ('CS3208', 'Internet and Web Technology', 3),
                    ('IP3403', 'Industrial Safety Engineering', 3)
                `);

                // Enroll student
                db.run(`INSERT INTO enrollments (student_id, subject_id) VALUES 
                    (1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6),
                    (4, 1), (4, 2),
                    (5, 1)
                `);

                // Initialize Feedback Status
                db.run(`INSERT INTO feedback_status (student_id, subject_id, form_type, status) VALUES 
                    (1, 1, 'co', 'Pending'), (1, 1, 'teaching', 'Pending'), (1, 1, 'gap', 'Pending'),
                    (1, 2, 'co', 'Pending'), (1, 2, 'teaching', 'Pending'), (1, 2, 'gap', 'Pending'),
                    (1, 3, 'co', 'Pending'), (1, 3, 'teaching', 'Pending'), (1, 3, 'gap', 'Pending'),
                    (1, 4, 'co', 'Pending'), (1, 4, 'teaching', 'Pending'), (1, 4, 'gap', 'Pending'),
                    (1, 5, 'co', 'Pending'), (1, 5, 'teaching', 'Pending'), (1, 5, 'gap', 'Pending'),
                    (1, 6, 'co', 'Pending'), (1, 6, 'teaching', 'Pending'), (1, 6, 'gap', 'Pending'),
                    (4, 1, 'co', 'Pending'), (4, 1, 'teaching', 'Pending'), (4, 1, 'gap', 'Pending'),
                    (4, 2, 'co', 'Pending'), (4, 2, 'teaching', 'Pending'), (4, 2, 'gap', 'Pending'),
                    (5, 1, 'co', 'Submitted'), (5, 1, 'teaching', 'Submitted'), (5, 1, 'gap', 'Submitted')
                `);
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
    // Show actual student names and registration numbers
    const sql = `
        SELECT u.name as student_name, u.reg_no, s.name as subject_name, f.form_type, f.status 
        FROM feedback_status f
        JOIN users u ON f.student_id = u.id
        JOIN subjects s ON f.subject_id = s.id
        WHERE s.faculty_id = ?
    `;
    db.all(sql, [req.params.facultyId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ submissions: rows });
    });
});

app.get('/api/faculty/:facultyId/responses', (req, res) => {
    const sql = `
        SELECT r.student_id, u.reg_no, s.name as subject_name, r.category as form_type, r.question_id, r.rating
        FROM responses r
        JOIN subjects s ON r.subject_id = s.id
        JOIN users u ON r.student_id = u.id
        WHERE s.faculty_id = ?
    `;
    db.all(sql, [req.params.facultyId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ responses: rows });
    });
});

app.get('/api/admin/submissions', (req, res) => {
    const sql = `
        SELECT u.name as student_name, u.reg_no, s.name as subject_name, f.form_type, f.status 
        FROM feedback_status f
        JOIN users u ON f.student_id = u.id
        JOIN subjects s ON f.subject_id = s.id
    `;
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ submissions: rows });
    });
});

app.get('/api/admin/export-excel', async (req, res) => {
    const { subjectCode, subjectName, facultyName, type } = req.query;
    
    const queryDB = (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    };

    try {
        let studentsSql = `SELECT id, name, username as email, reg_no, semester, branch FROM users WHERE role = 'student'`;
        let facultySql = `SELECT id, name, username as email FROM users WHERE role = 'faculty'`;
        let subjectsSql = `SELECT s.id, s.code, s.name, u.name as faculty_name FROM subjects s LEFT JOIN users u ON s.faculty_id = u.id`;
        let responsesSql = `
            SELECT r.id, u.name as student_name, s.name as subject_name, r.category, r.question_id, r.rating 
            FROM responses r
            JOIN users u ON r.student_id = u.id
            JOIN subjects s ON r.subject_id = s.id
        `;

        let conditions = [];
        let params = [];
        
        if (type === 'subject') {
            if (subjectCode) { conditions.push(`s.code LIKE ?`); params.push(`%${subjectCode}%`); }
            if (subjectName) { conditions.push(`s.name LIKE ?`); params.push(`%${subjectName}%`); }
        } else if (type === 'faculty') {
            if (facultyName) { conditions.push(`u.name LIKE ?`); params.push(`%${facultyName}%`); }
        }

        if (conditions.length > 0) {
            let whereClause = " WHERE " + conditions.join(" AND ");
            subjectsSql += whereClause;
            responsesSql += " WHERE r.subject_id IN (SELECT s.id FROM subjects s LEFT JOIN users u ON s.faculty_id = u.id " + whereClause + ")";
        }

        const studentsData = await queryDB(studentsSql);
        const facultyData = await queryDB(facultySql);
        const subjectsData = await queryDB(subjectsSql, params);
        const responsesData = await queryDB(responsesSql, params);

        const coMappingData = [
            { Subject: 'Compiler Design', CO: 'CO1', PO1: 3, PO2: 2, PO3: 0, Target: '75%' },
            { Subject: 'Deep Learning', CO: 'CO1', PO1: 2, PO2: 3, PO3: 1, Target: '75%' },
            { Subject: 'Data Mining', CO: 'CO1', PO1: 3, PO2: 2, PO3: 1, Target: '75%' },
            { Subject: 'Internet and Web Technology', CO: 'CO1', PO1: 2, PO2: 2, PO3: 2, Target: '75%' }
        ];
        
        const facultyPerfData = [
            { Faculty: 'Dr. Smith', Subject: 'Compiler Design', Teaching_Score: 8.6, Comm_Score: 8.2, Overall: 8.4, Remarks: 'Excellent' },
            { Faculty: 'System Admin', Subject: 'Deep Learning', Teaching_Score: 7.5, Comm_Score: 7.8, Overall: 7.6, Remarks: 'Good' },
            { Faculty: 'System Admin', Subject: 'Data Mining', Teaching_Score: 6.5, Comm_Score: 6.8, Overall: 6.6, Remarks: 'Needs Improvement' }
        ];

        // Format dates and metadata
        const metadata = [{ Generated_On: new Date().toLocaleString(), Export_Type: type || 'complete', Record_Count: subjectsData.length }];

        const wb = xlsx.utils.book_new();
        
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(metadata), "Metadata");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(studentsData), "Students");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(facultyData), "Faculty");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(subjectsData), "Subjects");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(responsesData), "Feedback Responses");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(coMappingData), "CO Mapping");
        xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(facultyPerfData), "Faculty Performance Summary");

        const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
        
        res.setHeader('Content-Disposition', `attachment; filename="Feedback_Report_${new Date().toISOString().replace(/[:.]/g, '-')}.xlsx"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buffer);
        
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
