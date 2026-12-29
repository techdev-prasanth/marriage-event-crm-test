# Verdant Events CRM

A complete, responsive Event Management CRM with role-based permissions (Manager and Employee), automatic server-side lead scoring, a full approval workflow, and immutable audit history.

This workspace includes:
- **Frontend (`/src`)**: React + Vite + React Router + Axios with a restrained dark green, off-white, and neutral grey business UI.
- **Live Preview Server (`/server`, `/server.ts`)**: Express + Node SQLite (`node:sqlite`) exposing the exact REST API on port `3000` so the app runs immediately in preview.
- **Django REST Framework Backend (`/backend`)**: Complete, beginner-friendly Python/Django/DRF/SimpleJWT backend using SQLite locally and ready for PostgreSQL via `DATABASE_URL`.

---

## Quick Start (Windows PowerShell)

### 1. Prerequisites
- Python 3.11+ (`python --version`)
- Node.js 22+ (`node -v`)

### 2. Run the Django Backend

```powershell
# Move into the Django backend folder
cd backend

# Create and activate a Python virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install backend dependencies
pip install -r requirements.txt

# Copy environment variables template
Copy-Item ..\.env.example .env

# Run database migrations
python manage.py makemigrations crm
python manage.py migrate

# Start the Django development server (http://127.0.0.1:8000)
python manage.py runserver
```

### 3. Run the React Frontend

Open a **second** PowerShell terminal in the project root:

```powershell
# Install frontend dependencies
npm install

# Start the live preview server (Express + SQLite + Vite on http://localhost:3000)
npm run dev
```

To point a standalone Vite dev server directly at Django on port 8000, configure a `/api` proxy in `vite.config.ts` targeting `http://127.0.0.1:8000`.

### 4. Create the First Manager Account
1. Open the app in your browser.
2. Click **Create manager account** (`/signup`).
3. Enter your **Business name**, **Full name**, **Email**, **Password**, and **Confirm password**.
4. The first registered account creates the business workspace and receives the **Manager** role automatically.

### 5. Create Employee Accounts
1. Sign in as the Manager.
2. Open **Team** from the left sidebar (visible only to managers).
3. Enter the employee's name, email, temporary password, and select **Employee**.
4. Share those credentials with the employee so they can sign in.

### 6. Test the Approval Workflow
1. Sign in as the **Employee**.
2. Create a new lead with an event date, detailed requirements (30+ characters), budget >= quoted amount, **Responsive**, and **High** buying intent — the backend computes a **100/100 High** score automatically.
3. Click **Submit for Approval**. The approval status moves from **Draft** to **Pending Approval**.
4. Sign in as the **Manager**, open **Pending Approvals**, and review the lead.
5. Test **Request Changes** (requires a comment), then resubmit as the employee, and finally **Approve** or **Reject** (rejection requires a reason).
6. Check the chronological **Approval & Audit History** section on the lead details page, and **Audit History** in the sidebar to see preserved snapshots even after a lead is deleted.

### 7. Test Password Reset (Console Email)
1. Click **Forgot password?** on the sign-in screen and enter an account email.
2. Check your terminal running Django or Node.js — the reset URL is printed directly to the console.
3. Open that URL in your browser and choose a new password.

### 8. Run Automated Tests

Django backend tests:
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py test crm
```

Live Node/SQLite API tests:
```powershell
npm run test:api
```
