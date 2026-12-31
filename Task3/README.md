\# 🚀 FixTogether – Collaborative Project Management Platform



FixTogether is a full-stack project management and team collaboration web application developed as part of the \*\*CodeAlpha Internship – Task 3\*\*.



It helps teams create projects, assign tasks, monitor progress, collaborate through comments, manage deadlines, and receive real-time notifications — all in one place.



\---



\## ✨ Features



\### 🔐 User Authentication

\- User registration and login.

\- JWT-based authentication.

\- Profile management and profile photo uploads.

\- Password change functionality.



\### 📁 Project Management

\- Create and manage multiple projects.

\- Owner, Manager, and Member roles.

\- Role-based permissions.

\- Add and manage project members.

\- Project completion tracking.



\### ✅ Task Management

\- Create and assign tasks to team members.

\- Set task priorities and deadlines.

\- Track To Do, In Progress, Completed, and Overdue statuses.

\- Edit and reassign tasks based on permissions.

\- Prevent duplicate task assignments.

\- Upload and download task attachments.



\### 👥 Team Collaboration

\- Task comments and discussions.

\- Deadline extension requests.

\- Task reassignment requests.

\- Project activity timeline.

\- Team workload tracking.



\### 🔔 Real-Time Notifications

\- Task assignment notifications.

\- Task status update notifications.

\- Comment notifications.

\- Deadline notifications.

\- Real-time updates using Socket.IO.



\### 📊 Project Insights

\- Project progress tracking.

\- Task statistics and completion rates.

\- Team workload distribution.

\- Project activity history.

\- Interactive Kanban board.



\---



\## 🛠️ Technologies Used



| Technology | Purpose |

|---|---|

| Node.js | Backend runtime |

| Express.js | Backend framework |

| MongoDB Atlas | Cloud database and file storage |

| Mongoose | Database modelling |

| JWT | Authentication |

| bcryptjs | Password hashing |

| Socket.IO | Real-time communication |

| Multer | File uploads |

| HTML5 | Frontend structure |

| CSS3 | Styling |

| JavaScript | Frontend functionality |



\---



\## 🖥️ Project Screenshots



\### 🔑 Login Page

!\[Login Page](screenshots/Login%20Page.png)



\### 📊 Dashboard

!\[Dashboard](screenshots/Dashboard%20Page.png)



\### 📁 My Projects

!\[My Projects](screenshots/My%20Projects%20Page%20.png)



\### ➕ Create Project

!\[Create Project](screenshots/Create%20project.png)



\### 📋 Project Details

!\[Project Details](screenshots/Project%20Details.png)



\### ✅ Project Tasks

!\[Project Tasks](screenshots/Project%20Tasks.png)



\### 📌 Kanban Board

!\[Kanban Board](screenshots/Kanban%20Board.png)



\### 📈 Project Insights

!\[Project Insights](screenshots/Projects%20Insights.png)



\### 📉 Project Progress

!\[Project Progress](screenshots/Project%20Progress.png)



\### 👥 Team Tasks

!\[Team Tasks](screenshots/Team%20Tasks.png)



\### 🕒 Activity Timeline

!\[Activity Timeline](screenshots/Activity%20TimeLine.png)



\### 🔔 Notifications

!\[Notifications](screenshots/Notifications.png)



\### 👤 My Profile

!\[My Profile](screenshots/My%20Profile.png)



\### 📅 Deadline Submission

!\[Deadline Submission](screenshots/Deadline%20Submission.png)



\---



\## ⚙️ Installation and Setup



\### 📌 Prerequisites

\- Node.js

\- npm

\- MongoDB Atlas account



\### 1️⃣ Clone the Repository



```bash

git clone https://github.com/Kodamsiri16/codealpha\_tasks.git

```



\### 2️⃣ Navigate to Task3



```bash

cd codealpha\_tasks/Task3

```



\### 3️⃣ Install Dependencies



```bash

npm install

```



\### 4️⃣ Configure Environment Variables



Create a `.env` file in the Task3 directory.



Add the following variables:



```env

PORT=5000

MONGO\_URI=your\_mongodb\_atlas\_connection\_string

JWT\_SECRET=your\_secure\_random\_secret

```



Replace the placeholder values with your own credentials.



\*\*⚠️ Important:\*\* Never upload your `.env` file or database credentials to GitHub.



\### 5️⃣ Run the Application



```bash

npm start

```



Open your browser and visit:



```text

http://localhost:5000

```



\---



\## ☁️ Deployment



The application uses \*\*MongoDB Atlas\*\* for cloud database and file storage and is configured for deployment using \*\*Render\*\*.



\---



\## 🎓 Internship Project



\*\*CodeAlpha Internship – Task 3\*\*



\*\*Project Name:\*\* FixTogether – Collaborative Project Management Platform



\---



⭐ \*Built to make team collaboration and project management easier!\* 🚀

