# Student Admission Register, GBELS Gul Hassan Samoo

| | What it carries | Who sees it |
|---|---|---|
| **GBELS Register.apk** | The school page, and a register kept on that one phone | The school page: everyone with the app. The register: only that phone |
| **School website on GitHub** | News, events, about, links, forms by email. Free, no server | Everyone |
| **Register on a server** (this folder, on Render) | The same, plus one online register | Khalil Ahmed and every administrator he approves see the same students, on any phone |
| **index.html** | Everything, in one file for a computer | Whoever uses that computer |

**Students never go to GitHub.** GitHub carries only the school page. For one register that several people share, use the server.

## GitHub: control the website and the app

1. Make an account on github.com.
2. In the app, sign in as the owner. Open **More**, then **GitHub**.
3. Follow the steps there to make a token. Choose only the school's repository. Permissions: **Contents** Read and write. To put the website online from the app, also **Pages** and **Administration** Read and write.
4. Write the repository as `your-name/gbels-school`, paste the token, press **Connect**. Use a new repository, not one that holds another website.
5. Open **School page**. Set the cover photograph, your name and picture, numbers and social accounts, colours, news and events. Press **Publish**.
6. Back on **GitHub**, press **Put the page online**. After a few minutes the website opens at `https://your-name.github.io/gbels-school/`.
7. The website sends its own emails, so FormSubmit asks for **Activate Form** once more, the first time somebody uses a form there.

Each event gets its own folder, for example `events/2026-12-20-annual-day/`. Pictures that are removed also leave the repository when you publish, but GitHub keeps old versions in its history. Do not publish a picture that should never be public, and ask parents before showing children's faces.

**On another phone:** install the app, open the school website in Chrome, press **Open in the school app**. From then on the app shows new posts by itself.

Never send the token to anyone. If it leaks, delete it on github.com and make a new one.

## Accounts and approval

- Anyone can press **Create account**. Khalil Ahmed gets an email. Nobody can sign in before he approves.
- **On the server:** the request shows under Administrators with **Approve** and **Decline**.
- **On separate phones without a server:** the request comes by email. Open Administrators, write that email under **Allow an email**. With GitHub connected, the person can then sign in on his own phone. He has his own, empty register there, not the school's.
- The owner can also allow an email first. The person gets a message and makes his own password.
- After approving, send the ready message by WhatsApp or SMS too. The automatic email goes through FormSubmit as a copy and can land in Spam.
- The email to a new person is also seen by Khalil Ahmed.

## Forms from families

A family can fill the admission form on the website or in the app on its own phone. The form comes to khalilsamoo01@gmail.com with a **form code**. Copy the code, open **Waiting**, press **Add a form from an email**. B-Form and CNIC numbers and pictures are never put in the email, so check them at the school.

## The phone app

1. Send `GBELS Register.apk` to the phone and open it. Android asks to allow installing from this place. Allow it once.
2. Open the app, press **Office**, then **Start the school office**, and choose the owner password.
3. Write the **recovery code** on paper. If the password is forgotten, nothing else opens the register.
4. On the dashboard, follow the reminder to **save a full copy** every week. Keep the file on Google Drive or another phone. If the phone is lost, the copy brings everything back.

Files are saved in Downloads, in the folder GBELS Register. When Android asks about "keep app data" while uninstalling, tick it, or the register on the phone is erased.

**When the website is ready:** save a full copy in the app, open the website, and use Administrators, "Open a full copy". Students, photographs and scans all move. Then open School page, Numbers and social accounts, write the address under **Online register** and publish. The app on every phone then offers to open it.

## index.html

Open it in Chrome on a computer. Keep using the same file in the same place and the same browser, because the browser keeps the register for that file. Do not clear the browser's site data. Emails cannot be sent from a page opened as a file. On a phone, use the app instead.

## Try the website on a computer first

You need Node.js 20 or newer.

1. Open this folder in a terminal.
2. Run `npm install`, then `npm start`.
3. The terminal shows a setup code. Open http://localhost:3000/owner-setup, type the code and choose a password.

On a computer, everything is kept in the file `data/register.db`. Copy that file to keep a full copy, with photographs and scans. To start again from nothing, stop the program and delete the `data` folder.

Emails go to khalilsamoo01@gmail.com even from a trial. To stop that, put `MAIL_OFF=1` in a file named `.env`.

## Put it online, free

The website needs two things: a place to run (Render) and a place to keep the register (Turso). Render's free plan wipes its own disk whenever it sleeps, so **do not enter real students until Turso is connected**. The Administrators page shows a red warning if it is missing.

1. **Turso.** Make an account at turso.tech and create one database. Copy its URL (it starts with `libsql://`) and create a token.
2. **GitHub.** Make a new **private** repository and upload everything in this folder, except `node_modules`, `data` and `.env`.
3. **Render.** Make an account at render.com. Choose New, then Blueprint, and pick the repository. Render asks for three values:
   - `OWNER_SETUP_CODE`: a long secret that only Khalil Ahmed knows, 16 letters or more
   - `TURSO_DATABASE_URL`: the URL from step 1
   - `TURSO_AUTH_TOKEN`: the token from step 1
4. When Render says the site is live, Khalil Ahmed opens `/owner-setup` on the new address, types the setup code and chooses his password. The code works once.
5. He opens **School page**, adds the school seal and the cover photograph, then opens **Administrators** and approves the others.
6. He opens his email, finds the message from FormSubmit (look in Spam too) and presses **Activate Form**. Then he presses "I pressed Activate Form" on the Administrators page. Messages that were waiting go out.

On the free plan the site sleeps after 15 minutes without a visitor. The next visit takes about a minute to open.

If the web address changes later, FormSubmit asks for Activate Form again.

## If the owner forgets his password

Put a new `OWNER_SETUP_CODE` in Render's Environment page, let it restart, and open `/owner-setup` again. Nothing on the register changes.

## How it treats some things

- **Import, blank cells.** A blank cell never wipes what is already on the register.
- **Import, rows left out.** A row is left out if the G.R. number, name or father's name is blank, if a class, status or date cannot be read, or if a new student has no class. A bad B-Form or CNIC does not stop the row. That number is left blank and shown in the preview.
- **Serial numbers** are not used again after a delete.
- **Backups.** A copy is made before every change, and only the latest 20 stay. On a busy day that can be a few hours of work, so download the Excel file every week as well. Backups do not hold photographs or scans. Those stay in the database.
- **Bring back one student.** Open a backup on the Excel page and press "Bring back" beside the name. The rest of the register does not change.
- **Removed forms.** A family form that the office removes is erased after 30 days.
- **Email contents.** Messages pass through FormSubmit, an outside service. They carry names, G.R. numbers, class and status, and never passwords, B-Form or CNIC numbers, or files.

## For whoever looks after the code

`npm run build` makes `dist/index.html`. `scripts/build-app.sh` makes the APK. The folder `android/signing` holds the key that signs the app. **Keep it safe and private.** Without it, a new version cannot be installed over the old one. It is left out of Git on purpose.

`npm test` runs the checks on a throwaway database. School details are in `public/js/shared.js`. The owner's email is in `src/config.js`. Colours are in `scripts/colors.mjs` (`npm run colors`). To build an app that already knows the school page, run `SCHOOL_REPO=your-name/gbels-school scripts/build-app.sh`. Fonts are Lexend, Literata, Zilla Slab, Atkinson Hyperlegible Next and Noto Naskh Arabic, all under the SIL Open Font License.
