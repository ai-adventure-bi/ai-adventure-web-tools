# 3D Lab account generation preview

1. Apply `web-hq/database/018-lab-generation.sql` in **Web HQ Test**.
2. Add the server-side secret `WEB_HQ_TRIPO_API_KEY` for **Preview → studio-foundation**. Use a Tripo key you intend to spend from during the hosted test. Without the key, account image review remains available and the new generation controls are hidden.
3. On the preview, sign in as an assigned teacher, select the classroom under **Account image review**, choose a student and set their generation balance to one. Ensure the class permits Tripo and the classroom session is open or unrestricted.
4. Sign in as the student, submit a PNG or JPEG, and have the teacher approve it. Back as the student, open **Show generation options** for that image and confirm **Generate model**. Use **Check generation** for updates.
5. As the teacher, download and inspect the result, then **Release model**. The student can then download the GLB and import it into the Workshop using the existing upload flow.

Each classroom credit authorises one model request. Tripo bills separately under its own pricing. An upload failure before the generation request returns the classroom credit. A task failure or ambiguous generation response keeps the attempt recorded, and the same image cannot trigger a second paid request. Review ambiguous attempts in the Tripo dashboard before allocating another credit.

The account flow uses direct image-to-model generation and serves the provider's temporary model link through an authenticated route. Import the released GLB and save an editable Workshop copy to retain it. Generation and release are separate from print submission.
