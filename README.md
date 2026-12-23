# Employee Management System (MERN Stack · MongoDB & Mongoose)

A full-stack **Employee Management System** built with React, Vite, Tailwind CSS, Node.js, Express.js, MongoDB, and Mongoose ODM.

All relational SQL tables are converted into 8 normalized MongoDB collections using Mongoose ObjectId references, embedded phone number arrays, self-referencing manager links, unique/compound indexes, and MongoDB aggregation pipelines.

## Collections

1. `departments` — Department ID, unique name, location, description, created date
2. `designations` — Designation ID, title, grade, minimum & maximum basic pay
3. `employees` — Employee ID, profile fields, embedded `phoneNumbers` array, `department`/`designation` ObjectId refs, self-referencing `manager` ref
4. `salaries` — Salary ID, employee ref, Basic Pay, HRA, Special Allowance, computed `totalSalary`, `effectiveFrom`, revision history (`isCurrent`)
5. `attendances` — Unique `(employee, attendanceDate)` daily records, check-in/out times, status, remarks
6. `leaveRecords` — Leave applications (`Casual`, `Sick`, `Earned`, `Loss of Pay`), workflow status (`Pending`, `Approved`, `Rejected`), reviewer tracking
7. `payrolls` — Unique `(salary, payMonth, payYear)` monthly payroll records with automated formula calculation snapshots
8. `users` — Role-based login accounts (`Admin`, `Manager`, `Employee`) with bcrypt-hashed passwords

## Payroll Calculation Rules

- `Days Present = Working Days - Unpaid Leave Days`
- `Gross Pay = (Basic Pay + HRA + Special Allowance) * Days Present / Working Days`
- `Provident Fund = 12% of Basic Pay`
- `Tax Deduction`:
  - `10%` of Gross Pay if `Gross Pay > 100,000`
  - `5%` of Gross Pay if `Gross Pay >= 50,000`
  - `0%` otherwise
- `Net Pay = Gross Pay - PF Deduction - Tax Deduction`

## Development Login Credentials

All three role accounts are seeded idempotently on first server startup (or via `npm run seed`):

| Role | Email | Default Password |
| :--- | :--- | :--- |
| Admin / HR | `admin@ems.local` | `EmsPass@2026` |
| Manager | `manager@ems.local` | `EmsPass@2026` |
| Employee | `employee@ems.local` | `EmsPass@2026` |

You can override the default seeded password by setting `SEED_DEFAULT_PASSWORD` in `.env`. After signing in, change your password from **My Profile**.

## Environment Variables

Copy `.env.example` to `.env`:

```env
MONGO_URI=           # Optional: MongoDB Atlas or local MongoDB URI. Leave blank to use the embedded persistent MongoDB instance in ./data/mongodb
PORT=3000            # Server port
JWT_SECRET=          # Strong random string for signing JWTs (auto-generated securely in memory if omitted)
CLIENT_URL=          # Optional allowed frontend origin for CORS
```

## Running the Application

```bash
# Install dependencies
npm install

# Run full-stack server (Express API + MongoDB + Vite dev middleware)
npm run dev

# Optional: run idempotent seed script standalone
npm run seed

# Production build
npm run build

# Start production server
npm start
```

## Folder Structure

```text
├── server.ts                  # Express + MongoDB + Vite entry point
├── server/
│   ├── config/db.ts           # External MONGO_URI or persistent embedded WiredTiger MongoDB
│   ├── models/                # 8 Mongoose schemas & models
│   ├── controllers/           # REST controllers with Zod validation & MongoDB aggregations
│   ├── routes/                # Express route modules for every domain
│   ├── middleware/            # JWT auth, cookie parsing, RBAC, rate limit, error handler
│   ├── seed/                  # Idempotent sample data seeder
│   └── utils/                 # Payroll calculator, JWT helper, pagination & date utilities
├── src/
│   ├── components/            # Modal, ConfirmDialog, PaginationBar, Avatar, StatusText, EmptyState
│   ├── layouts/               # Responsive sidebar & top bar DashboardLayout
│   ├── pages/                 # Login, Dashboard, Departments, Designations, Employees, Profile, Salaries, Attendance, Leaves, Payroll
│   ├── context/               # AuthContext & ToastContext
│   ├── services/api.ts        # Axios client holding JWT in memory + HttpOnly cookie credentials
│   ├── types/                 # Shared TypeScript interfaces
│   └── utils/                 # Currency/date formatters & jsPDF payslip generator
└── .env.example
```

## Completed Modules

- Authentication & RBAC (`Admin / HR`, `Manager`, `Employee`) with bcrypt hashing, JWT tokens, HttpOnly iframe-safe session cookies, and password updates
- Dashboard with 9 live MongoDB-aggregated KPIs and 4 interactive Recharts visualizations
- Department Management (CRUD, duplicate guard, live employee count, delete protection)
- Designation Management (CRUD, grade filter, min/max basic pay validation)
- Employee Management (CRUD, search/filters/pagination, multiple 10-digit phones, self-referencing managers, complete profile view)
- Salary Management (revision history, live total calculation, designation pay band validation)
- Attendance Management (daily/monthly views, attendance percentage, check-out validation, unique daily index)
- Leave Management (apply, team manager approval/rejection, admin review, date validation)
- Payroll Management (automated formula generation, duplicate month prevention, printable payslip modal, PDF download via jsPDF)
