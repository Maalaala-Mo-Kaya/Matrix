# Sched Matrix: Class Scheduling System. User Manual

Sched Matrix is a web-based class-scheduling system for a school. This manual is for the people who run the schedule. It explains each screen, button and rule in plain language.

## Contents

1. [What Sched Matrix does](#1-what-sched-matrix-does)
2. [Before you start](#2-before-you-start)
3. [Signing in and your account](#3-signing-in-and-your-account)
4. [Finding your way around](#4-finding-your-way-around)
5. [Dashboard](#5-dashboard)
6. [Configuration](#6-configuration)
7. [Generating the schedule](#7-generating-the-schedule)
8. [Problem Reports](#8-problem-reports)
9. [Viewing and exporting the timetable](#9-viewing-and-exporting-the-timetable)
10. [Archives](#10-archives)
11. [TESDA placement](#11-tesda-placement)
12. [Troubleshooting and FAQ](#12-troubleshooting-and-faq)
13. [Glossary](#13-glossary)
14. [System scope and administrator functions](#14-system-scope-and-administrator-functions)

---

## 1. What Sched Matrix does

Sched Matrix builds the class schedule for one school term. You describe the school once (buildings, rooms, courses, subjects, teachers). The system then places every class of every block in a room, with a teacher, at a time, and reports the classes it could not place so you can fix them.

Everyone signs in with their own **username** and password. What you can see and change depends on your **role** (see [Roles and what they can do](#roles-and-what-they-can-do)). Everything you do applies to the **workspace term**, the term shown in the top bar.

### The usual workflow for a semester

1. **Set up Configuration.** Add the term, then make sure buildings, rooms, departments, courses, blocks, subjects (with curriculum), and teachers are complete.
2. **Check the Dashboard.** Schedule readiness should show **8 of 8 ready** ("Ready to generate").
3. **Generate.** Open **Generate Schedule** and choose **Generate Master Schedule**.
4. **Review and resolve problems.** Open **Problem Reports**. Use **Auto-Fill Unassigned Slots**, **Resolve** by hand, or **Re-Generate**.
5. **Finalize.** Choose **Finalize** when you are satisfied.
6. **Export.** Download the CSV or Excel files from **Archives** (or from the Master Schedule panel).
7. **Archive.** Selecting a newer term later archives this one automatically. Archived terms stay viewable and exportable but cannot be changed.

---

## 2. Before you start

- Installation, database and developer notes are in [SETUP.md](SETUP.md), [README.md](README.md), [backend/README.md](backend/README.md) and the frontend README. They are not repeated here.
- To open the app, start it with `run.bat` (see SETUP.md), then open **http://localhost:5173** or **http://127.0.0.1:5173** in your browser.
- Use one of those two addresses exactly. Other addresses or ports can fail with "Origin not allowed." (see [Troubleshooting](#12-troubleshooting-and-faq)).
- Development sign-in details are kept in `backend/seed/dev_admin.local.json`. This manual does not list them.

---

## 3. Signing in and your account

### Sign in

![Sign-in page](.docs/manual/images/login.png)

1. Open the app. The page **Sign in to Sched Matrix** appears ("Enter your username and password.").
2. Type your **Username**, then your **Password**. Select the eye icon (**Show password** / **Hide password**) to see or hide what you typed.
3. Select **Sign in**.

Messages you may see:

- **Enter your username and password.** A field was empty.
- **Incorrect username or password.** One of them was wrong. The password field is cleared. The message does not say which one was wrong.
- **Too many attempts. Try again in N seconds.** After 5 wrong tries in a row, sign-in is blocked for 30 seconds. Each further wrong try doubles the wait, up to 15 minutes. A correct sign-in resets the count.
- **Something went wrong. Try again.** The server could not be reached.

### Forgot your password

![Forgot password, step 1](.docs/manual/images/forgot-password.png)

1. On the sign-in page select **Reset it** (after "Forgot your password?").
2. **Step 1 of 3, Answer your security questions.** Type your **Username** and select **Continue**. The questions for that account appear. Type an answer for every question, then select **Continue**.
   - If the account has no security questions, the page says "No security questions are set for this username. Ask an administrator to reset your password."
   - Answers ignore capital letters and extra spaces.
   - A wrong answer shows "One or more answers are incorrect. N attempts left."
   - After 3 wrong attempts, recovery locks for 5 minutes. The page shows "Too many attempts. Try again in mm:ss." with a countdown. When it reaches zero the form returns.
3. **Step 2 of 3, Set a new password.** Fill **New password** and **Confirm password**, then select **Reset password**.
   - The password needs at least 8 characters, including at least one letter and one number ("Use at least 8 characters." / "Include at least one letter and one number.").
   - A strength meter shows weak, fair or strong. Strong means 12 or more characters with a symbol or mixed upper and lower case.
   - Both fields must match ("Passwords do not match.").
4. **Step 3 of 3, Password reset.** Select **Back to sign in**.

The reset step is valid for 10 minutes. If it expires you will see "This reset link is no longer valid. Start again."; begin again from step 1. **Back to sign in** is available on steps 1 and 2.

### Changing your password

While signed in, open the account menu, choose **Settings** and use the **Change password** section. See [Settings](#settings-your-profile-password-and-security-questions). If you have forgotten your password, use **Reset it** on the sign-in page instead.

### Settings: your profile, password and security questions

![Change password](.docs/manual/images/change-password.png)

Select the account button (the round letter at the top right), then **Settings**. The page has three sections. Everyone can use them, whatever their role.

#### Profile

- **Display name**: the name shown in the account menu. Select **Save profile** (it is available once you change the name). Success message: "Profile saved." An empty name shows "Enter a name."
- **Username** and **Role** are shown but cannot be changed here. An administrator sets them.

#### Change password

1. Type your **Current password**.
2. Type a **New password**: at least 8 characters, with at least one letter and one number. The strength meter shows weak, fair or strong.
3. Type it again in **Confirm new password**.
4. Select **Change password**.

Success message: "Password changed. Other sessions were signed out." You stay signed in here; every other browser or device is signed out. Other messages: "Incorrect password." (the current password is wrong; wrong tries count toward the same lockout as sign-in), "Choose a password different from the current one.", "Passwords do not match.", and "Too many attempts. Try again in N seconds."

#### Security Questions

![Security Questions](.docs/manual/images/config-security-questions.png)

These are the questions Forgot Password asks for your account. Answers are never displayed.

1. Select **Edit questions**.
2. Change each **Question** and retype every **Answer** (saved answers are never shown). Use **Add question** (up to 5) or the X to remove one (at least 1 must remain).
3. Select **Save questions**, then confirm **Replace the security questions?** with **Save**.

Success message: "Security questions saved." Saving also resets any recovery lockout. Three wrong attempts lock recovery for 5 minutes. Answers ignore capital letters and extra spaces.

### Session expiry

Your sign-in lasts 12 hours. If it ends while you work (or you open a page after it ended), the app returns you to the sign-in page. Sign in again. Saved records are not lost.

### Log out

Select the account button (the round letter at the top right), then **Log out**. On a phone, open the menu first; **Log out** is at the bottom. You return to the sign-in page.

---

## 4. Finding your way around

![Dashboard with the term selector open](.docs/manual/images/dashboard-term-selector.png)

### Top bar

The dark blue bar at the top of every page holds, from left to right: the **Sched Matrix** logo, the five sections, the **workspace term** selector, and the account button (the first letter of your name). The section you are on is underlined.

The five sections:

| Section | What it is for |
|---|---|
| **Dashboard** | Overview of the workspace term |
| **Configuration** | Terms, buildings, courses, subjects, faculties and rooms |
| **Generate Schedule** | Build the master schedule for the workspace term |
| **Problem Reports** | Conflicts, vacated slots and manual fixes |
| **Archives** | Past terms and CSV exports |

The account button opens a small menu: your name and role, **Settings** and **Log out**. Press Escape to close it. A role that cannot use a section does not see it in the bar (see below).

Below the bar, each page starts with its title, one line of description and its main buttons on the right. Keyboard users can press Tab once on any page to reach the **Skip to content** link. Buttons and links are at least 44 pixels high so they are easy to tap.

When the workspace term is archived, a yellow strip under the bar says "You are viewing an archived term. It is read-only." Select **Switch to the current term** to go back to the newest term.

### Roles and what they can do

Every account has one role. The role decides which sections you see and whether you can change things. Names and descriptions below are the ones the system starts with.

| Role | What it can do |
|---|---|
| **SuperAdmin** | Everything, including users, roles and logs. |
| **Admin** | All configuration and scheduling. |
| **Scheduler** | Generates and edits schedules and resolves problems. Configuration is read-only. |
| **Viewer** | Read-only: schedules, the dashboard, problem reports and configuration. |

- **Configuration** is shown only to roles that can see configuration records. Without permission to change them, every Configuration tab is read-only: the Add, Edit, Deactivate and Delete buttons are unavailable.
- **Generate Schedule** is shown only to roles that may generate and finalize a schedule.
- **Resolve, Auto-Fill and Finalize** need the permission to resolve problems. A role without it still sees the buttons, but the server answers "Your role does not allow this." The full list of permissions and what each role holds is in [section 14](#14-system-scope-and-administrator-functions).
- The Users and Roles screens are not part of the menu yet, so accounts and roles are set up by whoever installs the system.

### The workspace term selector

The selector button shows the term every page is working on. Select it to see the list, newest first. Each entry shows the academic year ("AY 2026-2027"), the semester, and **Archived** if it is archived.

- Choosing the term already selected does nothing.
- Choosing an older term opens it **read-only**.
- Choosing a **newer** term first asks **Switch to ...?**. The message says the older terms "become archived and read-only. Their schedules stay available in Archives." Select **Switch and archive** to continue or cancel to stay.
- If there is no term yet, the bar shows **No term yet · Create one**, which opens **Semester / Terms**.
- If terms cannot load, select **Terms failed to load · Retry**.

**Read-only** means you can look at and export the schedule, but you cannot add, edit, generate, resolve or finalize. The Add buttons and Generate / Re-Generate are unavailable, and pages say so ("This term is archived and read-only").

### Mobile menu

![Mobile menu](.docs/manual/images/mobile-menu.png)

On a screen narrower than a laptop, the sections are hidden. Select the **Open menu** button at the top right. The menu lists the sections, and at the bottom the term selector and **Log out**. Select **Close menu**, choose a page, or press Escape to close it.

### Search, filters and pages

- Most lists have a search box ("Search buildings", "Search subjects" and so on) that filters as you type.
- Some lists have a dropdown filter (for example **Department**, **Building**, **Course**, **Reason**).
- Lists show **25 rows per page**. At the bottom, "Showing 1-25 of N" and the **Previous page** and **Next page** buttons move through the list.
- On narrow screens some columns are hidden to save space.

### Messages (toasts)

Short messages appear at the bottom right, for example "Department updated." or "Program year levels saved." Success messages stay about 4 seconds, error messages about 7 seconds. Select the X to close one.

### Confirmation dialogs

Before something that cannot be easily undone, a dialog asks you to confirm. Read the text, then select the action button (for example **Delete**, **Deactivate**, **Switch and archive**) or **Cancel**.

### Delete and Deactivate rules (all Configuration lists)

- Choosing **Delete** or **Deactivate** first shows what the record is used by.
- **Delete** is blocked while anything uses the record. The dialog reads "Cannot delete ...", "It is still used by ... Records that are referred to are deactivated instead of deleted, so past schedules keep pointing to them." Select **OK**. The one exception is a **building**: it can be deleted even while rooms use it. The dialog says "This will also affect N rooms ...": its rooms and their priority rules go with it, and their scheduled classes lose the room and appear in Problem Reports to resolve.
- For buildings, departments, courses, subjects and rooms, **Delete** and **Deactivate** ask you to **type the name** of the record before the confirm button works.
- A deleted record is hidden, not erased. If you add the same record again, the old one is **restored** (the message says "restored").
- **Deactivate** hides the record from dropdowns and skips it in new schedule generation. Past schedules and archives still show it, and existing slots stay until the next Re-Generate.
- **Reactivate** switches a record back on immediately, with no dialog.
- Some records can never be deleted, only deactivated (courses, blocks, subjects, teachers, rooms). Terms are never deleted.

---

## 5. Dashboard

The Dashboard shows the state of the workspace term.

The page title is the workspace term ("AY 2026-2027 · 1st Semester").

- **Term overview.** Shows the term's status, its schedule (scheduled slots and open problems) and setup, then the next step:
  - With no schedule: **Generate schedule**. With a schedule: **View schedule**, plus **Review N problems** if any are open.
  - **Configuration** opens the setup. If items are missing it says "N setup items are missing".
  - For an archived term it says "This term is archived, so it can be viewed and exported but not changed." and offers **Open in Archives**.
  - With no term at all it says **Create the first academic term** and offers **Open Semester / Terms**.
- **Schedule readiness.** A line reading **N of 8 ready** above an eight-part bar. "Ready to generate" appears at 8 of 8. Otherwise it says "N missing before generating". Items marked "needs attention" do not block generation. Under the bar, the **Setup checklist** lists the eight items in two columns. Select one to open the tab that fixes it.
- **Record counts.** Eight figures: **Faculties**, **Buildings**, **Subjects**, **Rooms**, **Programs** (SHS, College, TESDA), **Departments**, **Courses**, **Blocks**. Each shows the total and how many are active. Select a figure to open its Configuration tab.
- **Blocks per course.** A horizontal bar for each course showing its number of sections, with **Manage** to open Courses.

| Checklist item | What it needs |
|---|---|
| **Academic term** | A term exists ("No term yet" otherwise). |
| **Buildings** | At least one building. |
| **Active rooms** | At least one active room. |
| **Departments** | At least one active department. |
| **Configured blocks** | At least one block with a headcount. A warning shows how many blocks have no headcount. |
| **Active subjects** | At least one active subject. |
| **Curriculum** | At least one curriculum row. A warning shows courses with blocks but no curriculum. |
| **Complete faculties** | At least one active teacher with both department and employment type. A warning shows how many are incomplete. |

A red mark means missing, a yellow mark means ready but needs attention, a green check means ready.

---

## 6. Configuration

Configuration has nine tabs, listed down the left side of the page (on a phone, choose one from the **Section** dropdown), in this order: **Semester / Terms**, **Buildings**, **Time Shifts**, **Employment Types**, **Departments**, **Courses & Blocks**, **Subjects & Units**, **Faculties**, **Rooms**. Password and security questions are on the [Settings](#settings-your-profile-password-and-security-questions) page.

How all tabs work:

- Each change **saves immediately**. There is no overall Save button.
- To add, select the **Add ...** button at the top right of the list. A dialog opens with the fields. Fields marked with a red star are required. Select **Save**, or **Cancel** to close.
- To change a record, select **Edit** on its row.
- Names that must be unique show a message such as "A building with this name already exists."
- **Adding something that was deactivated or deleted before brings the old record back** instead of making a second one (the message says "... restored." instead of "... added."). Blocks and room priority rules are not restored this way.
- If your role cannot change configuration, the tabs open read-only.
- Error messages appear next to the field or at the top of the dialog.
- In an archived (read-only) term, adding is disabled.

### 6.1 Semester / Terms

A term is one semester of an academic year. It starts as a blank schedule on the shared school data.

**Add a term:** select **Add term**, then fill:

- **Academic year**: two consecutive years, for example 2025-2026. It starts filled with the current year pair.
- **Semester type**: choose from the list ("Choose a semester type").

Select **Save**. A term is unique by academic year plus semester type ("A term with this academic year and semester already exists."). After saving, a dialog asks **Add TESDA batch dates now?** Choose **Open TESDA batches** or **Not now**. TESDA is optional for each term.

**Edit:** a term can be edited only until it has a generated schedule ("This term already has a generated schedule, so it can no longer be edited.").

**Table columns:** **Academic year**, **Semester**, **Status** (Active, Archived, and a **Workspace** mark for the one in use).

**Row buttons:**

- **Use as workspace** (or **Open read-only** for an archived term) makes it the workspace term. Choosing a newer term asks **Switch and archive** and archives the older terms. Success message: "Workspace term set. N older terms archived."
- **Edit**.

Terms are never deleted.

#### Sub-view: Semester types

![Semester types](.docs/manual/images/config-semester-types.png)

Open it with the **Semester types** button. **Semester / Terms** at the top returns you.

Fields:

- **Semester name**: for example 1st Semester.
- **Semester code**: 1 to 3 characters, used in block names (for example CS12C). It is fixed once saved.
- **Order in the year**: 1 means first. It decides which term is newer.
- **Other words (optional)**: comma-separated words a prospectus uses for this semester; bulk upload uses them to read headings.

Row buttons: **Edit**, **Deactivate** or **Reactivate**, **Delete**. A deactivated type is hidden from new terms and blocks, while existing ones keep it. Names and codes must be unique.

#### Sub-view: TESDA batches

![TESDA batches](.docs/manual/images/config-tesda-batches.png)

Open it with the **TESDA batches** button. A **Term** dropdown chooses which term to work on (archived terms show "(archived)" and are read-only).

Select **Add batch** and fill:

- **TESDA course**: only active TESDA courses are listed.
- **Year level**: within the TESDA year range.
- Start and end dates. Leave both blank while the dates are **pending**. The end date must be on or after the start date.

There can be only one batch per course and year level per term ("This course and year level already has a batch this term."). Course and year level cannot change later; delete the batch and add a new one. Row buttons: **Edit dates**, **Delete**. A course and year level with no batch is not offered this term.

Saving runs TESDA placement for that batch, see [section 11](#11-tesda-placement).

### 6.2 Buildings

![Add building](.docs/manual/images/config-buildings-add.png)

For campus buildings. Select **Add building**, type **Building name**, select **Save**. Names are unique. The list shows **Building** and **Rooms** (how many rooms). Buttons: **Edit**, **Delete**. Deleting a building also removes its rooms and their priority rules; classes in those rooms show up in Problem Reports (see [Delete and Deactivate rules](#delete-and-deactivate-rules-all-configuration-lists)).

### 6.3 Time Shifts

Named hours a block can prefer, such as Morning or Evening. Select **Add shift**:

- **Shift name**: unique.
- **Start time** and **End time**: the end must be later ("The end time must be later than the start time.").

Buttons: **Edit**, **Delete**. A shift used by blocks cannot be deleted.

### 6.4 Employment Types

Teaching-load limits (the panel title is "Employment Types"). Select **Add type**:

- **Name**: unique.
- **Minimum units** and **Maximum units**: whole numbers, 0 or more. The maximum must be at least the minimum ("Maximum units must be at least the minimum units.").

Schedule generation never gives a teacher more than the maximum. The minimum is shown for reference; only the maximum is enforced. Buttons: **Edit**, **Delete**.

### 6.5 Departments

Departments own courses and teachers, and can hold room priority hours. Select **Add department**, type **Department name** (unique). The list shows **Courses**, **Teachers** and **Status**.

Buttons: **Edit**, **Deactivate** (or **Reactivate**), **Delete**. Delete works only when no course, teacher or room priority rule refers to the department; otherwise deactivate it.

### 6.6 Courses & Blocks

#### Courses

![Courses](.docs/manual/images/config-courses.png)

Use the **Department** dropdown to filter, and **Search courses** to find one. The **View** switch shows the courses as a **Table** (default) or a **Tree**. Select **Add course**:

- **Department**: choose an active department.
- **Code**: up to 10 characters (for example BSIT). Unique ("Another course already uses this code.").
- **Course name**: unique inside the department.
- **Program**: SHS, College or TESDA, shown with its year range, for example "College (years 1-4)".

The **department, code and program are fixed once added**. To change them, add a new course. Courses are **deactivated, never deleted**.

Row buttons: **Blocks** (opens that course's blocks), **Edit**, **Deactivate** or **Reactivate**.

**Tree view.** Departments, courses, year levels and blocks are drawn as a tree from left to right.

- Select a department, course or year to **collapse** or expand it. A course shows how many blocks it has ("+ N" / "− N").
- **Double-click** a department or course name to rename it, then press Enter to save or Escape to cancel ("Department renamed." / "Course renamed.").
- **Drag a course onto another department** to move it there ("Moved CODE to ..."). Only courses can be moved, and only onto departments.
- Right-click a node, or use its **...** button, for the actions: **Edit**, **Deactivate** or **Reactivate**, and **View blocks** (on a course). Select a block to open the course's blocks.
- Use the zoom in, zoom out and fit-to-view buttons, or the mouse wheel, to move around a large tree. The Department filter and search also apply.

Top buttons:

- **All blocks** opens every block.
- **Program year levels** sets the **Lowest year** and **Highest year** for each program. A range cannot shrink past a year level that a block or batch already uses.

#### Blocks

![Blocks](.docs/manual/images/config-blocks.png)

A block is one section of a course, year level and semester. The system builds its name: course code, year, semester code, then the next free letter (for example CS12C). Select **Add block**:

- **Course**, **Year level** and **Semester**: fixed once saved. The name, year and semester cannot be changed; add a new block and deactivate the old one.
- **Headcount**: number of students, 1 or more. Leave it empty while the section is not configured. Blocks without a headcount show **Not configured** and are skipped by generation.
- **Preferred time**: **Time shift** (then choose a **Time shift**), **Custom times** (then **Start** and **End**), or **Not set**.
- **Merge-eligible**: can share a class with blocks of other courses taking the same subject, year level and semester.

**Create several** makes many blocks at once: choose **Course**, year level, **Semester** and **How many** (1 to 50). They get the next free letters and have no headcount until you edit each one. If the letters run out you see "Only N block letters are left for this year level."

Row buttons: **Edit**, **CSV** (that block's schedule), **Deactivate** or **Reactivate**. Blocks are never deleted.

### 6.7 Subjects & Units

![Subjects and Units](.docs/manual/images/config-subjects.png)

Select **Add subject**:

- **Code**: unique ("Another subject already uses this code.").
- **Descriptive title**: the same title cannot exist under another code ("This title already exists under another code. Change the code or the title.").
- **Lecture units** and **Lab units**: 0 or more, but not both 0 ("Lecture and lab units cannot both be 0.").
- **Lecture sessions / week** and **Lab sessions / week**: 1 to 6. Leave blank for the default, where each total is split into two sessions on paired days. Use 1 to keep a class whole (for example PE).
- **Taught in all semester types** or, instead, **Or only in** a chosen set. Choose all or at least one ("Choose All semester types, or at least one.").
- **Lecture room type** and **Lab room type** (lab is available only when lab units are above 0). "Any room type" means no requirement.
- **Department (optional)**: teachers of this department are tried first among unranked teachers.

Subjects made by bulk upload have no department or room types until you set them here.

Row buttons: **Edit**, **Teachers**, **Deactivate** or **Reactivate**. Subjects are **deactivated, never deleted**.

**Unit rules** (top button): **Hours per lecture unit** and **Hours per lab unit**, each more than 0 and at most 10 (steps of 0.5). Lecture and lab hours are worked out separately as units times hours per unit. These are edited, not added or deleted.

**Teachers** (teacher priority): opens "Teacher priority" for that subject. Rank 1 is tried first. Use the arrows to move a teacher up or down, the X to remove, and **Add a teacher** then **Add**. Select **Save ranking**. A teacher can appear once, only active teachers can be ranked, and each must still be within the unit limit and free at the time. If no ranked teacher is free, the system falls back to the other teachers who can teach the subject. With no ranking, any such teacher may be used.

#### Bulk upload: Curriculum

Select **Bulk upload** to import a prospectus for one course. See [Bulk upload](#bulk-upload-csv-or-excel-files) below.

- Choose the **Course** and enter the **Effective school year (start)** (4 digits; for SY 2024-2025 enter 2024). The fields must be filled before **Choose file** works.
- Columns (CSV or Excel): `year_level`, `semester`, `code`, `title`, `lecture_units`, `lab_units`. Semester headings are matched using each semester type's **Other words**.
- **Template** downloads an example file.
- **Read a photo** reads a photo of the printed prospectus (JPG or PNG, up to 15 MB) instead of a file. It shows "Reading the prospectus…" (usually under 10 seconds) with **Cancel**, then fills the staging table with the year, semester, code, title and lecture and lab units of every course row. Take the photo straight on, in good light, with the whole page in view.
  - A note above the table says how many rows were read. Check each row against the prospectus: faded print can turn a 6 into a 5, and rows with no units printed (such as LLP) are left out.
  - A warning appears when the prospectus title does not look like the chosen course, or when its "Effective SY" differs from the school year you entered.
  - **Similar Code Found** (also for CSV and Excel files) means an existing subject's code differs by one character, for example GE5103 and GE6103. If the photo misread it, change the code; if it is really a new subject, select **Mark reviewed**.
  - The photo is read on the server and is not stored.

### 6.8 Faculties

![Faculties](.docs/manual/images/config-faculties.png)

Select **Add teacher**:

- **Full name**: unique within the department ("This department already has a teacher with this name.").
- **Department** and **Employment type**. Without both, the teacher is saved as **Incomplete** and skipped by schedule generation.
- **Teaches all levels**, or **Levels taught** (SHS, College, TESDA). Choose All levels, or at least one program.
- **Can teach all subjects**, or choose the subjects ("Find a subject" searches). The ranked order per subject is set on Subjects & Units.
- **Preferred time windows (optional)**: **Add window** with a day, start and end. It is a preference only. The end must be later than the start, and windows on the same day cannot overlap.

Row buttons: **Edit**, **CSV** (that teacher's schedule), **Deactivate** or **Reactivate**. Teachers are never deleted.

**Faculty Departure.** Deactivating a teacher who has scheduled classes in a non-archived term opens **Deactivate [name]?** with two options (and **Cancel · keep the teacher active**):

- **Option A, Unassign only this teacher** (Recommended): classes keep their room and time. Each vacated class goes to Problem Reports with the reason **Faculty Departure**, where Auto-Fill picks the next qualified teacher.
- **Option B, Full re-generate of the active term**: shows an **Overwrite confirmation**. **Confirm and re-generate** rebuilds every automated slot without this teacher. Locked manual overrides stay, but this teacher is removed from them.

A teacher with no classes is deactivated immediately.

#### Bulk upload: Faculties

Select **Bulk upload**. No fields need filling first. CSV columns: `name`, `department`, `employment_type`, `levels`, `subjects`, `windows`.

- **levels**: All, or program names (SHS, College, TESDA).
- **subjects**: codes or titles separated by semicolons, or All.
- **windows**: like `Mon 08:00-12:00`, separated by semicolons.
- Departments and employment types are matched by name, ignoring spaces and capitals.
- A missing department or employment type is not an error: the teacher saves as Incomplete. A name that matches nothing must be fixed. Two people may share a name, so a duplicate can be kept as a new teacher after review.

### 6.9 Rooms

![Rooms](.docs/manual/images/config-rooms.png)

Filter by **Building**. Select **Add room**:

- **Building**
- **Room name**: unique within the building ("This building already has a room with this name.").
- **Room type**: pick from the list or choose **+ Create New Room Type**, enter **Room type name** (unique, "This room type already exists."), and it is selected for you. New types can only be created from **Add room**.
- **Capacity**: 1 or more.

Changing a room's capacity or type does not move existing slots; they stay until the next Re-Generate.

Row buttons: **Edit**, **Rules**, **CSV** (that room's schedule), **Deactivate** or **Reactivate**. Rooms are never deleted.

#### Sub-view: Priority rules

![Priority rules](.docs/manual/images/config-room-priority-rules.png)

Open with **Priority rules** (or **Rules** on a room row). It reserves a room for a department on days and hours, for example TESDA in a workshop, Monday to Friday, 8 AM to 5 PM. Use the **Room** dropdown to filter.

Select **Add rule**: **Room**, **Department**, **Days** (choose at least one; one rule is saved per day), start and end times. Rules of the same room cannot overlap on a day. A rule only reserves hours in a term that has a TESDA batch with dates; otherwise it is ignored. Buttons: **Edit**, **Delete** (rules are deleted, not deactivated).

### Bulk upload (CSV or Excel files)

Both bulk uploads work the same way:

1. Choose the setup fields (if any), then select **Choose file**. Pick **CSV** or **Excel** (`.xlsx`) in the import window, then drag one or more files onto it or select **Choose files**. Each file can be up to 2 MB, and the file type must match your choice. Files with the same columns are combined into one batch. Select **Import**. The first row must be the header; columns are matched by name. Select **Template** and choose CSV or Excel to download an example.
2. The rows appear in a **staging table**. Nothing is saved yet. Every cell can be edited. The system checks the rows as you edit and shows badges on each: **Clean / Verified**, or flags with a reason. Counters show "N rows" and "N need attention" or "All rows ready". If you leave and return, a notice says "You have an unsaved batch of N rows from your last visit. Save it, or discard it to start over." with a **Discard** button. The rows are kept in this browser only.
3. For each flagged row, edit the cell, select **Delete row**, or select **Mark reviewed** (**Undo reviewed**). For a curriculum row that matches an existing subject you may select **Use existing**. The system never changes a row for you.
4. **Confirm & Save** unlocks when every flagged row is edited, deleted or marked reviewed. A dialog says "Save N rows?" with **Save all**. All rows are saved together; if anything fails, nothing is saved.
5. **Cancel upload** asks **Cancel this upload?**. **Discard rows** throws away the staged rows; nothing has been saved.

Upload errors: "[file] is not a CSV / an Excel file.", "[file] is larger than 2 MB.", "A file could not be read. Check that it is a valid file and try again.", "The file has no data rows. Check that it is a CSV with a header row.", "No known columns found. Expected: ...".

---

## 7. Generating the schedule

![Generate Schedule after a run](.docs/manual/images/generate-result.png)

Open **Generate Schedule**. It works on the workspace term.

- **No schedule yet:** the page says "No schedule yet for this term". Select **Generate Master Schedule**. The system first checks the setup data, then gives every configured block its rooms, teachers and times ("Checking the setup data, then placing rooms, teachers and times...").
- **A schedule exists:** a **Re-Generate** button appears. It opens **Overwrite Confirmation**: the automated slots and open problems are cleared and placed again. Locked manual fixes are kept ("N locked manual fixes will be kept"). Faculty Departure problems stay open. Select **Re-Generate** to continue.
- **Archived term:** the page says "[term] is archived" and offers **Open Archives**. Archived terms cannot be generated again.
- **No term yet:** the page offers **Add a term**.

### The result banner

When the run finishes: "Generation complete: N classes placed in N slots." followed by "N locked slots kept." (if any) and either "N problems logged for Problem Reports." or "No problems were logged."

Below it, a problems section shows either **Conflict-free** ("Every class was placed. The schedule is ready for CSV download or archiving.") or "N open problems" with a count per reason and **Review in Problem Reports**.

### Capacity check

Before you generate, **Generate Schedule** can show a **Capacity check** card. It appears when the teachers cannot cover every class, or when a block's hours are full. It is a warning only: you can still generate, and the classes that do not fit land in Problem Reports.

- **Teachers are short by about N units:** the classes need more units than the qualified teachers have left. The list shows where the shortage falls (an estimate). Add teachers, or add subjects to teachers who still have units, in **Faculties**.
- **No teacher can teach these subjects:** add the subject to a teacher's subjects.
- **Blocks with little or no room in their hours:** the block's classes fill (almost full) or pass (over its hours) its weekly hours. Widen its shift or custom times in **Courses & Blocks**.

### If setup data is missing

Generation stops with **Generation halted: setup data is missing** and "Nothing was changed". Each missing item links to the tab that fixes it. Select **Yes, open [item]** to go to the first one, or **Not now**.

---

## 8. Problem Reports

![Problem Reports](.docs/manual/images/problems.png)

Open **Problem Reports** after generating. The header shows the term, **Draft** or **Finalized**, "N open problems · N slots without a teacher", and the buttons on the right. If the term has no schedule, the page says "No schedule to report on" and offers **Go to Generate Schedule**.

### Draft and Finalized

A schedule is **Draft** until you select **Finalize**. Finalized means the schedule is ready for CSV download or archiving; you can still fix it later.

### The problem list

**Problem / Conflict Report** lists each open problem with **Reason**, **Class** (subject, Lecture or Lab, or "Whole block" when the whole block is the problem), **Block** and **Details**. If more than one reason is present, a **Reason** dropdown (All reasons) filters the list. Reasons:

| Reason | Meaning |
|---|---|
| **No Room Available** | No suitable room of the right type and size was free while the block was free. |
| **No Qualified Teacher Available** | No active, complete teacher could teach it, or every qualified teacher is at the maximum units. The details name the teachers and their units. |
| **Schedule Clash** | The class could not be placed without a clash: the block's week is full, or the qualified teachers with units to spare were busy. |
| **No Curriculum** | The course has no curriculum for it. |
| **Subject Not Offered** | The subject is not taught in this semester type. |
| **Faculty Departure** | A teacher left; the class was vacated. |

Each reason shows a hint: "Auto-Fill can fill it", "Resolve by hand or re-generate", or "Fix the setup data, then re-generate" (with a **Fix in ...** link that opens the tab to fix: **Fix in Rooms**, **Fix in Faculties**, **Fix in Courses & Blocks** or **Fix in Subjects**).

### Buttons

- **Auto-Fill Unassigned Slots (N)**: gives each slot without a teacher the next qualified teacher who is free. Result: "Auto-Fill finished: N slots filled, N still open." or "No qualified teacher is free for the N open slots. Their problems stay open." It is disabled when no slots lack a teacher.
- **Re-Generate**: opens Generate Schedule with the **Overwrite Confirmation** ready.
- **Finalize**: asks **Finalize the schedule?** (or **Finalize with open problems?**). Select **Finalize** (or **Finalize anyway**), or **Back to the report**. You are then taken to Archives.
- **Resolve** (on a row): see below.

### Resolve by hand

1. Select **Resolve** on a problem (or select a class in the schedule grid to open **Manual override**).
2. In **Resolve by hand**, choose the **Day** (or **Days**), **Start** and **End** times, **Room**, and **Teacher**. In the teacher list, qualified teachers come first, in the order the engine would try them. Rooms and teachers show hints such as "not qualified", "wrong type" or "too small". Once a room and time are chosen, a **room timeline** shows that room's classes on each chosen day, the time you are proposing as a dashed band, and marks in red any class that overlaps it. Rooms with no classes show "Free all day". The suggested times use paired days, as the engine does. If a class can join another section (it then shares the same time, room and teacher as a merged class), use **Change** and choose **Teacher, room and time** or **Join another section** then **Class to join**.
3. Select **Force Assign / Lock**.

**Move a class by dragging.** In the schedule grid you can also drag a class onto another day and time. The room and teacher stay the same. Spots that would clash for the block, the teacher or the room are marked while you drag. The move is checked like a manual override: with a conflict the **This change breaks a rule** dialog opens, otherwise it is saved at once ("Class moved and saved as manual override.") and locked. Dragging is not available in an archived term.
4. The system checks time clashes, room capacity and room priority rules. If it finds a problem, **This change breaks a rule** lists them with three buttons: **Modify** (back to the form), **Cancel** (discard), or **Confirm Override** (save anyway).
5. The saved change is locked. Messages: "Saved and locked as a manual override." or "Override saved and locked. It breaks the rules shown, so check the grid."

Re-Generate keeps locked overrides.

In an archived term the report is read-only.

---

## 9. Viewing and exporting the timetable

The **Master Schedule** panel appears on Generate Schedule (and as **Schedule grid** on Problem Reports).

- Choose **View**: **By block**, **By teacher**, **By room** or **All classes**. Then pick the block, teacher or room in the dropdown. A weekly grid is shown, days across and times down. Each class is a coloured block showing its code and the other details (room and teacher for a block, and so on). Colours group classes by course; red marks a class with no teacher, as the note under the grid says. On a phone, swipe the grid sideways to see the later days. Merged classes show "Merged with ...". Borrowed rooms show their standby room. Vacated slots appear under "Unassigned (vacated)".
- **All classes** shows a searchable list (**Search classes**) with **Day**, **Time**, **Subject**, **Block**, **Room**, **Teacher** and **Status** (**Manual override** or Auto).

### CSV and Excel downloads

- **Export master (by room)** (the whole term), and **Export block**, **Export teacher** or **Export room** for the selected item. Each asks **Choose a file format** (CSV or Excel). Block, teacher and room lists also have a **CSV** button per row in Configuration.
- Files are named by kind and term, for example `Master_Room_Schedule_...csv`, and carry the term stamp.
- Success: "CSV export complete: [file name]". If nothing matches: "No generated schedule found for this selection." If the browser cannot save: "The file could not be saved."

---

## 10. Archives

![Archives](.docs/manual/images/archives.png)

**Archives** is for browsing past terms and exporting.

- The page header shows the workspace term, its status and its schedule size.
- **Terms** comes first (see below), then **Export a schedule**.
- **Export a schedule**: choose **Export scope** (**Master Schedule**, **Room**, **Teacher** or **Block**; the block list is labelled **Course / Year-Level Block**), pick the item, then **Preview**. The preview is read-only. Select **Download CSV**. Closing a preview before exporting returns you to the Dashboard. If writing the file fails, "The file could not be written" appears with **Retry**.
- **Terms** lists every term with its schedule size, status (**Finalized**, "N open problems", Draft) and a **View** button.
- **View** makes that term the workspace term, as the top-bar selector does. If the term is newer than the current one, you are asked **Switch to a newer term?** and older terms are archived on **Switch and archive**.
- Archived terms are **read-only**.
- A term with no schedule says "No generated schedule found for [term]. Pick another term below."

---

## 11. TESDA placement

TESDA placement is not a separate menu. It runs automatically when you save a TESDA batch (see [TESDA batches](#sub-view-tesda-batches)). It reports one of these results:

- **Dates pending:** if both dates are cleared, "the batch released N slots to regular classes".
- **No schedule yet:** "This term has no schedule yet. Generate Schedule will place the batch."
- **Placed:** "TESDA batch placed with no conflicts: N classes, N borrowed slots moved to standby rooms." If conflicts exist, problems are logged and you are taken to Problem Reports.

While a batch's dates are pending, regular classes may borrow TESDA rooms. Room priority rules reserve TESDA hours only when the term has a batch with dates.

---

## 12. Troubleshooting and FAQ

| Message or situation | What it means and what to do |
|---|---|
| **Incorrect username or password.** | Retype both, or use **Reset it**. After 5 wrong tries you must wait (30 seconds, then longer). |
| **Too many attempts. Try again in N seconds.** (sign in) | Wait for the time shown. |
| **Too many attempts. Try again in mm:ss.** (recovery) | Recovery is locked for 5 minutes after 3 wrong answers. Wait for the countdown. |
| **Your session has ended. Sign in again.** | Your sign-in (12 hours) ended. Sign in again. |
| **Origin not allowed.** / saving fails with 403 | You opened the app from the wrong address or port. Use `http://127.0.0.1:5173` or `http://localhost:5173`. |
| **Choose All semester types, or at least one.** | In a subject, tick **Taught in all semester types** or at least one semester. |
| **Choose All levels, or at least one program.** | In a teacher, tick **Teaches all levels** or at least one level. |
| **The end time must be later than the start time.** | Fix the shift or window times. |
| **Maximum units must be at least the minimum units.** | Fix the employment type units. |
| **... already exists.** (building, department, shift, employment type, room type, semester type, term) | Names are unique. Use another name, or edit the existing record. |
| **Another course / subject already uses this code.** | Codes are unique. |
| **Cannot delete: it is used by ...** | Something refers to it. Deactivate it instead (if the list offers it). |
| **This term already has a generated schedule, so it can no longer be edited.** | Create a new term instead. |
| **Archived terms are read-only.** | Switch to the active term in the top bar to make changes. |
| **Generation halted: setup data is missing** | Complete the listed items in Configuration, then generate again. |
| **No generated schedule found ...** | Generate the schedule first, or pick a term that has one. |
| **The file could not be written/saved** | Close the file if open in a spreadsheet, check the download folder, retry. |
| **... is not a CSV / an Excel file.** / file too large | Use a file of the type chosen in the import window, 2 MB at most. |
| **Use letters and digits only, starting with a letter.** | A code contains other characters; retype it. |
| **No qualified teacher is free ...** (Auto-Fill) | Resolve those by hand, add teacher skills, or Re-Generate. |
| **Terms failed to load · Retry** / **Try again** | The server could not be reached. Check that `run.bat` is running. |

**Can I change my password while signed in?** Yes. Open the account menu, choose **Settings** and use **Change password**. If you forgot it, use **Reset it** on the sign-in page; it needs your username and security-question answers.

**Why are some teachers not scheduled?** Teachers without a department or employment type are **Incomplete** and skipped.

**Why was a class not placed?** See the reason in Problem Reports. **No Room Available** usually means the block is too large or no room of the right type exists. A block without a headcount is skipped entirely.

**I deleted nothing, but the term list changed.** Selecting a newer term archives the older ones.

---

## 13. Glossary

- **Username:** the name you sign in with. Set by an administrator.
- **Role:** decides what a user can see and change (SuperAdmin, Admin, Scheduler, Viewer).
- **Academic term (term):** one semester of one academic year, such as AY 2026-2027, 1st Semester. Each term has its own schedule.
- **Workspace term:** the term every page is working on, chosen in the top bar.
- **Archived term:** an older term, read-only.
- **Semester type:** 1st Semester, 2nd Semester, Summer and so on. Its code appears in block names.
- **Program:** SHS, College or TESDA.
- **Course:** a program of study (for example BSIT) in a department.
- **Block:** a section of a course for one year level and semester (for example CS12C).
- **Headcount:** the number of students in a block.
- **Merge-eligible:** the block can share a class with other blocks.
- **Curriculum:** the subjects each course takes by year level and semester.
- **Curriculum version:** the prospectus a curriculum belongs to, set by the **Effective school year** when you bulk upload (for example SY 2024-2025).
- **Subject, units, lecture/lab:** a class with lecture and lab units that turn into hours using the **Unit rules**.
- **Unit rule:** the hours per lecture unit and per lab unit.
- **Room type:** the kind of room (Lecture and so on) a class needs.
- **Time shift:** a named range of hours (Morning, Afternoon) a block prefers.
- **Employment type:** a teacher category with minimum and maximum teaching units.
- **Priority rule (room priority rule):** reserves a room for a department on certain days and hours.
- **Teacher priority:** the ranked order in which teachers are tried for a subject.
- **TESDA batch:** the dates for a TESDA course and year level in a term.
- **Master schedule:** the full set of placed classes for a term.
- **Slot:** one class meeting (a day, time, room, teacher).
- **Locked / manual override:** a hand-made fix that Re-Generate keeps.
- **Problem / exception:** a class the system could not place or that was vacated.
- **Auto-Fill:** assigns a qualified, free teacher to slots without one.
- **Re-Generate:** rebuilds the automated slots after an **Overwrite Confirmation**.
- **Finalize:** marks the schedule ready for download or archiving.
- **Faculty Departure:** the process when a teacher with classes is deactivated.
- **Incomplete teacher:** a teacher missing a department or employment type.
- **Staging table:** the review table of a bulk upload before saving.
- **Room timeline:** the day-by-day view of a room's classes shown while resolving by hand.

---

## 14. System scope and administrator functions

This section lists every function of the system once, says where it is explained, and then lists what the **Admin** role can do.

### 14.1 Everything the system does

| Function | What it does | Manual | Flowchart page |
|---|---|---|---|
| Sign in, lockout, forgot password | Username and password, lockout after 5 wrong tries, recovery by security questions | [3](#3-signing-in-and-your-account) | 02 |
| Settings | Display name, change password, security questions (everyone, for their own account) | [3](#settings-your-profile-password-and-security-questions) | 24 |
| Dashboard | Term overview, readiness (8 setup items), record counts, blocks per course | [5](#5-dashboard) | 03 |
| Workspace term and archiving | Choose the term every page works on; a newer term archives the older ones | [4](#the-workspace-term-selector), [6.1](#61-semester--terms) | 03, 05 |
| Configuration, nine tabs | Terms and semester types, TESDA batches, buildings, time shifts, employment types, departments, courses and blocks, subjects and units, faculties, rooms and priority rules | [6](#6-configuration) | 04 to 17A |
| Bulk upload | Curriculum (CSV, Excel or a photo of the prospectus) and faculties (CSV or Excel), with a review table | [6](#bulk-upload-csv-or-excel-files) | 14, 15A |
| Capacity check | Warns when teachers or block hours cannot cover every class | [7](#capacity-check) | 18 |
| Generate and Re-Generate | Places every class in a room, with a teacher, at a time | [7](#7-generating-the-schedule) | 18 to 20 |
| TESDA placement | Places TESDA batches around the regular schedule | [11](#11-tesda-placement) | 07, 21 |
| Faculty departure | Deactivating a teacher with classes: unassign only them, or re-generate | [6.8](#68-faculties) | 16 |
| Problem Reports | Problem list, Auto-Fill, Resolve by hand, Finalize | [8](#8-problem-reports) | 22 |
| Schedule viewer | Grid by block, teacher or room, list of all classes, drag a class to move it | [9](#9-viewing-and-exporting-the-timetable) | 26 |
| Export | CSV or Excel for the master schedule, a block, a teacher or a room | [9](#csv-and-excel-downloads), [10](#10-archives) | 23, 26 |
| Archives | Browse past terms (read-only) and export | [10](#10-archives) | 23 |
| Roles and permissions | What each account may see and change | [4](#roles-and-what-they-can-do) | 25 (not on screen) |

Functions that exist but have **no screen yet**:

- **Users and Roles management.** Accounts and roles are stored in the database, but there is no menu to add users or change roles (flowchart page 25, "hidden for now"). The installer creates the accounts from the command line (see 14.3).
- **Activity and delete logs.** The permission exists, but there is nothing to open yet.
- **Schedule validation check** (`GET /api/schedule/validate`). It lists rule violations in the saved schedule (for example a locked slot with an unqualified teacher). Nothing in the app shows it.
- **Theme preference** (`PUT /api/preferences/theme`). The server can store a light or dark preference per user. The app has no switch for it.
- **Health check** (`GET /api/health`). Reports whether the server and database answer. It is used by scripts, not by people.

### 14.2 Administrator functions

The **Admin** role holds every permission except the three that belong to the SuperAdmin. An Admin can:

| Area | What the Admin can do | Permission |
|---|---|---|
| Configuration | View every tab; add, edit, deactivate, reactivate and delete records; use bulk upload; run faculty departure; set unit rules, teacher priority, program year levels and room priority rules | config.view, config.write |
| Generate Schedule | Open the tab, run Generate and Re-Generate, see the capacity check | schedule.generate |
| Dashboard, Archives, schedule viewer | See schedules, readiness and problem reports; browse past terms; export CSV or Excel | schedule.view |
| Problem Reports | Auto-Fill, Resolve by hand, move a class by dragging, Finalize | problems.resolve |
| Settings | Change their own name, password and security questions | any signed-in user |

Permission codes the system defines, and who holds them:

| Permission | Meaning | SuperAdmin | Admin | Scheduler | Viewer |
|---|---|---|---|---|---|
| schedule.view | See schedules, the dashboard and problem reports | yes | yes | yes | yes |
| config.view | See configuration records | yes | yes | yes | yes |
| config.write | Add, edit, deactivate and delete configuration records | yes | yes | no | no |
| schedule.generate | Generate and finalize a schedule | yes | yes | yes | no |
| schedule.edit | Change schedule slots by hand | yes | yes | yes | no |
| problems.resolve | Resolve problem reports | yes | yes | yes | no |
| archives.export | Browse archives and export files | yes | yes | yes | no |
| users.manage | Manage users | yes | no | no | no |
| roles.manage | Manage roles and their permissions | yes | no | no | no |
| logs.view | See the activity and delete logs | yes | no | no | no |

Notes:

- The server enforces **config.view / config.write** on every Configuration action, **schedule.generate** on Generate, and **problems.resolve** on Auto-Fill, Resolve and Finalize. **schedule.edit** and **archives.export** are defined and given to roles, but the server does not check them yet; the exports are made from data already shown on screen.
- A **Scheduler** can generate and fix schedules but cannot change configuration, so it cannot run a faculty departure or any bulk upload. A **Viewer** cannot generate, resolve or finalize.
- There is no screen to change a role's permissions or to add an Admin. Both are done by the installer (below).

### 14.3 Setup tasks for the installer (command line)

These are run in the `backend` folder with `uv run python -m app.cli ...`. They are for the person who installs or maintains the system, not for daily use. See [SETUP.md](SETUP.md) and [backend/README.md](backend/README.md).

| Task | Command | Notes |
|---|---|---|
| Create the first Admin | `init-admin` (add `--username NAME`) | Asks for a password and security questions. Only hashes are stored. |
| Replace an Admin's password | `init-admin --force` | |
| Create the hidden SuperAdmin | `init-superadmin` (add `--force` to reset its password) | Listed on no screen. |
| Save the live data as JSON | `export-snapshot` (add `--term ID`, `--out FILE`) | |
| Development only (`ENV=dev`) | `init-admin --defaults`, `seed`, `seed-sample`, `simulate`, `reset-data --yes` | Sample data and wiping school tables. Never on a real database. |
