FixTogether - Updated Project Package

IMPORTANT
- This package intentionally does not include .env or node_modules.
- Keep your existing local .env file in the project root. Do not replace it with .env.example.
- Do not share your .env file; it contains your JWT secret and database connection settings.
- Existing database records are not deleted or migrated. New Activity records and task attachment fields are added by Mongoose automatically.

Included upgrades
1. Project analytics dashboard and member workload: /project-insights.html
2. Project activity timeline: included in Project Insights
3. Task file attachments: upload/download from each task card (10 MB max; common image/PDF/Office/ZIP/text formats)
4. Kanban board: /kanban.html
5. Socket.IO real-time notifications, comments, task refreshes and activity refreshes
6. Activity logging for project/task/member/deadline actions
7. Notification sender field consistency fix
8. Task card rendering fix and overdue status display

Install/run
1. Copy/merge these files into your existing FixTogether project folder.
2. Keep your existing .env file.
3. From PowerShell:
   npm.cmd install
   node server.js
4. Open:
   http://localhost:5000/dashboard.html
   http://localhost:5000/project-insights.html
   http://localhost:5000/kanban.html

Notes
- File attachments are stored in private_uploads/tasks and are served only through authenticated download routes.
- Socket.IO uses the same JWT token as the REST API.
- Only the assigned member can change a task status. The server enforces this even for Kanban drag-and-drop.
- Manager permissions remain controlled by the Owner.
