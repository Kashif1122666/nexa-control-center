# Testing Nexa Labs from scratch

This walks through the whole flow with an empty database: add a client, start a
project, do the work, let the client approve it, deliver files and mark payment.

## 0. Start clean

```bash
npm run db:clean-demo   # removes the sample client, project, tasks and lead
npm run dev
```

Demo data is now opt-in. Set `SEED_DEMO_DATA=true` if you ever want it back.

Founder sign-in: <http://localhost:3000/login> using the founder credentials in
`.env.local`.

## 1. Add a client (and portal login)

1. Open <http://localhost:3000/clients>.
2. In **New client**, fill in the company name, contact and email.
3. In **Client portal access**, set a portal email and a password (8+ chars).
4. Click **Create client**.

The client now has a real portal user scoped to that client account only.

## 2. Create a project

1. Open <http://localhost:3000/projects/new>.
2. Select the client, enter a project name and description, choose a service
   type (this decides the milestone template), set a budget and dates, and pick
   any agents.
3. Click **Create project**, then open it from
   <http://localhost:3000/projects>.

The milestone template is created automatically.

## 3. Create and run work

1. Open <http://localhost:3000/tasks/new>.
2. Create a task, attach it to the project and assign an agent.
3. Open the task and click **Run task**.

Task execution needs a configured AI provider. If none is configured the task
fails honestly and records the reason; nothing is faked.

> **Note:** `Requires human approval` on a task is an *internal* approval before
> the agent runs. It is separate from the client's milestone approval below.

## 4. Deliver the work and ask the client to approve

On the project page (<http://localhost:3000/projects/<project-id>):

1. **Deliverables** → give it a title, set status **Delivered**, pick the
   milestone, attach a file (up to 10 MB) or a file URL, and submit.
2. **Milestones** → change the delivered milestone to **Awaiting approval** and
   click **Update status**.

The project moves to **Awaiting client**.

## 5. Client side

Sign in at <http://localhost:3000/portal/login> with the portal email/password
from step 1.

- <http://localhost:3000/portal> shows projects, payment badges and an
  **Action needed** card when something awaits approval.
- <http://localhost:3000/portal/projects/<project-id>:
  - **Approve milestone** accepts the delivered work.
  - **Reject and request changes** requires a note. The milestone returns to
    in progress and the founder is notified.
  - **Download** links fetch uploaded deliverable files.
  - **Download HTML** fetches published web pages.
- <http://localhost:3000/portal/support> opens a support ticket.
- <http://localhost:3000/portal/messages> sends a message to the team.

There is currently no "request a task" form in the portal. Clients request work
through a support ticket or a message, and the team turns it into a task.

## 6. Team handles the request

- <http://localhost:3000/support> updates ticket status.
- <http://localhost:3000/messages> replies to client conversations.
- Create a new task from the request, run it, upload the deliverable and set the
  milestone to **Awaiting approval** again.

## 7. Payment

Open <http://localhost:3000/finance>:

- **Mark as paid** or **Mark as not paid** for each project.
- There is no partial payment, pre-payment or payment gateway.
- The client portal immediately shows **Payment: Paid** or **Not paid**.

## Quick checklist

- [ ] Client created with a portal login
- [ ] Project created with milestones
- [ ] Task created and run
- [ ] Deliverable uploaded
- [ ] Milestone set to awaiting approval
- [ ] Client rejects once and the milestone returns to in progress
- [ ] Milestone set to awaiting approval again
- [ ] Client approves and the project completes
- [ ] Client downloads the file and the HTML page
- [ ] Project marked paid and visible in the portal
- [ ] Support ticket and message exchanged both ways
