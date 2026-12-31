# cupid-drop

Called clip-drop until December 2026. The repository, the page's address, the Google Drive folder and the folders on your PC keep that name.

Drag your videos onto your own web page and press **Upload** once. Each one is compressed on your device, goes to your YouTube, and plays on your page from there. The original is kept in your Google Drive. OBS can save the clips while you play, and one click on the page uploads the good ones afterwards.

**Everyone with a link can watch.** That includes your mic and voice chat, and everyone with your page sees every clip on it.

You need Windows, OBS Studio 29 or newer, a Google account and a GitHub account. Setup is done once. In the steps below, replace `YOUR_USER` with your GitHub user name.

## 1. Install the two helper programs

1. Install [Node.js](https://nodejs.org) (version 20 or newer) and [Git](https://git-scm.com). The default choices are fine.
2. If OBS is open, close it and open it again.
3. Open this `clip-drop` folder in File Explorer, click the address bar, type `powershell` and press Enter. Type every command below in that window.

Keep the folder where it is. OBS runs its script from here.

## 2. Put the folder on GitHub

Skip this step if the folder already came from your own public GitHub repository.

1. On github.com, create a new **public** repository named `clip-drop`. Do not add any files to it.
2. Run these one at a time. If the first says there is no such remote, carry on. Sign in if a window asks.

   ```
   git remote remove origin
   git remote add origin https://github.com/YOUR_USER/clip-drop.git
   git push -u origin main
   ```

## 3. Set up Google

Go to [console.cloud.google.com](https://console.cloud.google.com) and sign in with the Google account whose Drive you want to use.

1. Create a new project named `clip-drop` and make sure it is selected at the top of the page.
2. Open **APIs & Services > Library**, find **Google Drive API** and click **Enable**. Do the same for **YouTube Data API v3**.
3. Open **Google Auth platform > Branding** and click **Get started**. Enter `clip-drop` as the app name and your email, choose **External**, and finish.
4. Open **Google Auth platform > Audience**, click **Publish app** and confirm. It must say **In production**. If it stays on "Testing", your sign-in stops working after 7 days.
5. Open **Google Auth platform > Clients** and click **Create client**. Choose **Desktop app** and create it. Click **Download JSON** right away, because Google lets you download it only once.
6. Move that file into place. If your browser saves downloads somewhere else, change the first path.

   ```
   mkdir -Force $env:APPDATA\clip-drop
   Move-Item $HOME\Downloads\client_secret*.json $env:APPDATA\clip-drop\client.json
   ```

7. Open **APIs & Services > Credentials**, click **Create credentials > API key**, then open the new key and set both limits:
   - **Application restrictions:** choose **Websites** and add `https://YOUR_USER.github.io/*`. Do not add `/clip-drop` before the `*`. Browsers usually send only the first part of the address, so your page would be blocked.
   - **API restrictions:** choose **Restrict key** and tick only **Google Drive API**.

   Save, and copy the key. You need it in step 6.

## 4. Turn on your web page

In your GitHub repository, open **Settings > Pages**. Under "Source" choose **Deploy from a branch**, then branch **main** and folder **/docs**, and click **Save**. Your page is `https://YOUR_USER.github.io/clip-drop/`.

## 5. Sign in

1. Tell the uploader your page address. Run this, and click **Yes** when Notepad asks to create the file:

   ```
   notepad $env:APPDATA\clip-drop\config.json
   ```

2. Paste this line, put in your user name, keep no `/` at the end, then save and close:

   ```
   {"siteUrl": "https://YOUR_USER.github.io/clip-drop"}
   ```

3. Run the sign-in:

   ```
   node uploader/upload.mjs login
   ```

   Your browser opens. Choose your account and tick both boxes: Google Drive, and adding videos to YouTube. If the browser does not open, copy the long address from the window into it. The app can only see Drive files it created itself, and on YouTube it can only add videos. It makes a public Drive folder called `clip-drop`.

4. The window then shows your `folderId`. You need it in the next step.

## 6. Fill in your page

1. Run `notepad docs\config.js`. Put your own values in place of those there: `apiKey` is the key from step 3, `folderId` is the one from step 5, and `siteUrl` is your page address. Save and close.
2. Publish the change. If Git asks who you are, run the two commands it shows, then repeat the commit.

   ```
   git add docs/config.js
   git commit -m "Set up my clip page"
   git push
   ```

Anyone can read this key on your page. That is expected, and is why you limited it in step 3. Never copy anything from `%APPDATA%\clip-drop` into this folder.

### Add and delete from the page

This lets you, and only you, pick clips on your PC, and add, rename and delete clips on the page itself. Google checks every change, so a friend with the same address can't change anything.

1. In Google Cloud, with the `clip-drop` project selected, open **Google Auth platform > Clients** and click **Create client**. Choose **Web application**.
2. Under **Authorized JavaScript origins** add `https://YOUR_USER.github.io`, then click **Create**.
3. Copy the **Client ID**, the one that ends in `.apps.googleusercontent.com`. The page doesn't need the client secret, so leave that where it is.
4. Add it to `docs/config.js` as `clientId: "..."`, commit and push. This id is public, like the key.
5. Take the `server` entry out of `docs/config.js`. It is the address of this page owner's own sign-in server, which remembers one iPhone and two browsers on a PC. Without it the page signs you in with Google's window. Take out `cards` too: it is the address of this page owner's server that gives a shared link its title and picture in chat apps. Without it Share gives the page's own address. And take out `comments`, the server for this page owner's visitors: with it there, the switch for their comments shows and can't work.

Use the same Google Cloud project as in step 3, or the page can't change the clips OBS sent.

## 7. Set up OBS

1. Open **Settings > Output**. These names are for **Output Mode: Simple**. In Advanced mode the same settings are on the **Recording** and **Replay Buffer** tabs.
   - **Recording Format:** **Hybrid MP4 (.mp4)** or **MPEG-4 (.mp4)**. Other formats may not play in a browser.
   - **Video Encoder:** an H.264 one (x264 counts). **Audio Encoder:** AAC.
   - Tick **Enable Replay Buffer** and set **Maximum Replay Time** to 30 seconds.
2. Click **OK**, open **Settings > Hotkeys** and set a key for **Save Replay**.
3. Open **Tools > Scripts**, click **+** and choose `obs\clip-drop.lua` in this folder. It only saves, and opens your page after the game. The script is optional: without it your replay key saves clips just the same, without the sound and the page.

## 8. Use it

1. Before you play, click **Start Replay Buffer** in OBS. Do this each time you open OBS.
2. Press your Save Replay key when something good happens. **One sound** says the clip is on your PC.
3. When you stop the replay buffer or close OBS, your page opens at **My PC** if there are new clips. Nothing was uploaded: you pick there.

**Another sound** means OBS gave no clip. These are your Windows "Asterisk" and "Critical Stop" sounds, so you hear nothing if those are muted or set to none.

### Or let every clip post itself

This is off until you switch it on. The PC then makes the copy itself, while you play.

1. Install ffmpeg: `winget install --id Gyan.FFmpeg -e`. Open a new window afterwards.
2. Try this PC out with one of your clips: `node uploader/post.mjs --check "C:\path\to\clip.mp4"`. It says which encoder works and how fast it is, and sends nothing.
3. In **Tools > Scripts**, pick `clip-drop.lua` and read the text beside it. Choose who can watch on YouTube, what the title begins with and whether your clips are made for kids, and tick **Post every clip by itself**.

**Two sounds** then say it's on YouTube, and its link on your page is on your clipboard. The 4K copy goes to YouTube first and the original to Drive after it. Without ffmpeg, or for an HDR clip, the clip itself is posted. One clip is worked on at a time, a dropped connection goes on from where it was, and what isn't finished when you shut Windows down goes on when you open OBS again. YouTube takes up to 100 uploads a day from this app, and may take fewer from your channel.

## Pick your clips

**My PC** is there for you alone, on a computer where you're signed in. The first time, choose the folder OBS saves in: **Settings > Output** shows it. The page only reads that folder. It never changes, moves or deletes anything in it.

- **New clips come first**, game by game: a break of an hour and a half starts another game. What was made since your last visit says **New**, and a clip that is on your page already says so.
- **Click a clip** to watch it from your disk and give it a title. **Next** goes on to the next one in the list. The title goes along to your page and to YouTube. **Upload** is there as well.
- **Tick the ones you like and press Upload.** It says beside the button who can watch, and changes that for the next ones too. Each clip shows how far it is, then a link to copy. **Other apps** makes copies for TikTok and Instagram, or puts a clip on your page only.
- **Tick two or more and press Join** to make them one video. Drag them into order, then choose where to save it: the window opens in your clip folder, so the new video shows up here like any other clip. Recordings that match go in as they are: the page reads the file back and holds every picture against your clips before it says that it's saved. One that doesn't match in size, frame rate or kind of video (an older H.265 one beside H.264 ones, for example) is compressed to fit, only that one, and the page says which and why before you save. Its copy is held against the original picture by picture, and if it would look worse, nothing is saved. Its sound goes over untouched. The page names a clip that can't come along, like one with another number of sound tracks, HDR or another shape.
- **If the page is closed halfway,** the next visit offers to go on. What is on YouTube already isn't sent again.

Chrome and Edge remember the folder. On a later visit they ask once more: choose **Allow on every visit**, and from then on the clips are there at once. Firefox has no way to remember a folder, so there you choose it on every visit. Firefox may call that an upload, but nothing is sent.

## Add, rename and delete on the page

Open your page with `?owner` at the end, as in `https://YOUR_USER.github.io/clip-drop/?owner`, and sign in with the Google account your clips are in. The buttons only you have show up once that worked, in that browser alone. Everybody else reads your comments and sees no button. A sign-in lasts about an hour, or until you reload. With a sign-in server (`server` in `docs/config.js`) a browser on your PC that you let in opens by itself, and an iPhone asks for Face ID. `keys/` on your page is where devices are let in and removed. To go back to Google's window, take `server` out, commit and push.

- **Add clips or files:** tap **+**, choose, and press the button. Nothing goes on your page before that. Keep the page open until it's done. If the connection drops it goes on from where it was. H.264 video plays everywhere.
- **Change or delete a clip:** open it and tap the pencil beside its title. One sheet holds the title, the note, a comment, subtitles, the YouTube link, posting and deleting. Links you shared keep working. A file is deleted under **Files**.
- **Deleted things** go to your Google Drive trash for 30 days, where you can restore them. A clip's video on YouTube stays up: the page can't delete it, so do that in YouTube Studio.

The page can change what it added itself and what OBS sent. Something you dropped into the folder in Drive by hand can only be renamed or deleted in Drive. The date and time OBS wrote stay in the file's name when you rename a clip.

## Drop your videos

Drop one or more videos anywhere on the page, or tap **+** and choose them, also on a phone. Check the title and who can watch, and press **Upload** once. From there nothing is asked:

1. The copy is made on your own device, scaled up to 4K, on its graphics card where the browser can use it. While it is made, its pictures are held against the clip's. A busy graphics card can hand back old pictures over and over: then the copy is made again another way, and one that still doesn't follow the clip is never uploaded.
2. It goes to your YouTube, and the clip is on your page from that moment.
3. When all copies are up, the originals go to Drive, whole, for downloads and for when YouTube can't play.

**When YouTube takes no more videos that day,** the originals go to Drive right away and play on your page from there. The videos wait: while your page is open and you're signed in, it asks again every four hours, and sends them one after the other once YouTube takes them. Closing the page is fine, they go on in the same browser when you open it again. **Try now** asks at once, and **Skip YouTube** keeps a clip on your page only. The copies are kept in that browser until then. One that is gone is made again, from your clip folder or else from Drive. A phone takes nothing from Drive for that until you press **Try now**.

Keep the page open until it's done. Every video has its own line, with a link to copy at the end. If the page is closed halfway, the next visit names what is missing: choose the same files again and they go on, and nothing is sent to YouTube twice. An HDR clip, or one your browser can't open, goes to YouTube as it is. This needs **YouTube Data API v3** enabled in the same Google Cloud project (**APIs & Services > Library**).

**Other apps** is the way to TikTok, Instagram, a private YouTube video, or just your page:

- **Just my page** gets the original, and nothing goes to YouTube.
- **TikTok** gets the whole clip as a wide 1080p copy, and shows it with black above and below. A tall frame around it would leave the game a third of the pixels, because TikTok names its versions by their short side. **Fill the screen** makes a tall copy without bars that cuts off the sides. TikTok plays anything below 1080P at 30 fps, and it decides itself whether a post gets 1080P.
- **Instagram** gets a tall copy. Drag the bright part to choose what stays, or keep the whole picture over a blurred background. That background is a still picture, so the app spends what little it gives a clip on the game.
- **Both:** the page saves the copy and opens the app's site, and you post it there.
- **TikTok with one press** needs the small helper in `docs/helper/`, in Chrome on a computer: a web page can't put a file into another site. The TikTok copy's sheet has the download and the steps under **Skip the saving next time**. With it, **Put it in TikTok Studio** opens TikTok's upload page with the copy already in it, and you check it and press Post. The helper can only touch this page and TikTok's upload page, and never presses anything. When TikTok changes its page, or nobody is signed in, saving and dropping the copy still works. If your page has another address, change it in `docs/helper/manifest.json`, then run `node build.mjs`, which also makes the download.
- **YouTube** there also has a description, and **Private**.

A clip that already is what the app wants keeps its picture untouched: nothing is compressed, it only gets a new wrapper. For TikTok and Instagram that is a tall 9:16 one of at least 1080 × 1920, for YouTube a 4K one, because smaller clips look better there once they are made 4K. AAC sound is never compressed again either. Every other copy made on a computer is checked against your clip, and the page says how close it came in decibels: from 40 up the two are very hard to tell apart. That is before the app compresses it once more, which no copy can avoid.

A clip that is on the page already goes the same way, also one you put in the page's Drive folder by hand: open it, tap the pencil and press **Compress and post**, or **Copy for another app** when it is on YouTube already. On a PC where you chose your clip folder under **My PC**, the copy is made from the original there when it's the same recording, and nothing comes from Drive. The sheet says which one it uses. Otherwise the clip comes to your device first and the copy is made there. The original isn't touched or uploaded again. If Google holds the clip back because it was loaded too often, choose the same file on your device. A clip elsewhere in your Drive has to be moved to that folder first, and then everyone with your page can see it.

Chrome or Edge on a computer works best. Firefox can add, rename and delete as well, but may not open H.265 clips for a copy: the page says so and points to Chrome. TikTok and Instagram copies can't be made from HDR clips. `docs/fitplan.mjs` holds what each app gets, `docs/fit-worker.js` makes the copy: raise the number after their names wherever they are loaded with every change to either. The same goes for `docs/joinplan.mjs` and `docs/join-worker.js`, which join clips and pick the ones that have to be compressed.

## Subtitles

Clips you add on the page get subtitles by themselves when somebody speaks in them. For an older clip, open it on the owner page, tap the gear and then **Make subtitles**: they are made and saved there and then. If Google holds the clip back because it was loaded too often, the page asks for the same file from your device instead, and doesn't upload it again.

To correct them, open a clip, tap the pencil, open **Subtitles** and write lines like `0:03.2 Behind you!`, or tap **Write from speech**. Both run a speech model inside your own browser: the sound of the clip isn't sent anywhere, but the model is downloaded once (about 250 MB on a computer). Read the result through, because it gets words wrong. Subtitles wait until a copy is made and posted, because a phone has no memory for both. A phone makes the copy in pieces of about two seconds and keeps each one. If its browser closes the page halfway, the page says so on the next visit, and the same clip goes on from there.

Subtitles are saved as a small text file next to the clip, and the clip itself isn't changed. Viewers turn them on and off under the gear.

## Tunes

**Tunes** is for beats. Open that tab, tap **+** and choose a WAV, MP3 or FLAC, or drop it there. Type a tempo and a key if you like: the page doesn't guess, and shows nothing where you left them empty. It only takes them over when the file's name says them, as in `moth lamp 142bpm Fmin.wav`. The sound goes to Drive as it is, and anyone with your page can play and download it.

- **The list** is a playlist, newest first until you sort it: each row shows the beat's whole wave, under the title on a phone and beside it on a computer. A press on a row plays it and the next one follows; drag the wave of the one that plays to jump. A double click, the arrow at its end or the small player opens the beat. The buttons beside play go to the beat before and the next one; the one before only in the first 3 seconds, after that it starts this one again. The arrow keys left and right skip 4 bars, or 5 seconds without a tempo.
- **Categories:** Finished, Snippet, Incomplete and Scrapped. Press the pencil beside a beat's title, or choose one while you add it; press the chosen one again for none. The bar over the list shows one category or all of them, and what you started there plays on within it. Friends see the categories that hold a beat. They are only for order: a scrapped beat is as open to anyone as the others.
- **Your own order:** press the button with the two arrows over the list, then drag a beat by the lines at its end. A press on the lines moves it without dragging, and so do the arrow keys on them. The tick ends it. Everybody sees your order. In a category the beats of the others keep their places. A new beat comes first; a new version leaves its beat where it is.
- **Cover:** a picture of your own, or a plain one with the title on a colour. In the open beat it leans under a finger or the mouse, and comes back. A GIF or an animated WebP of up to 12 MB moves there; the list, the small player and the lock screen show its first picture.
- **From one beat to the next** colours, cover, words and wave fade into each other. On a computer the sound does too: the old beat plays until the next one sounds. An iPhone lets no page set the loudness, so there it goes straight on. The next beat is fetched while one plays, so that it's there at once. One of more than 16 MB, as a WAV or FLAC mostly is, comes in the last minute, up to 64 MB on a phone and 160 MB on a computer. With data saver on none of this happens.
- **Versions:** a sound with the same name as a beat that is there already is offered as its next version. **v1** and **v2** in the player switch at the same moment, so you can tell them apart.
- **Comments** stand on the play bar as they do on clips, for each version by itself.
- **Lossless:** a WAV, FLAC or AIFF plays as you exported it, and has a small mark that says so.
- **Swap the audio** in a beat's edit sheet puts another sound in the place of the open version. Title, cover, comments, day and link stay, and the old sound goes to Drive's trash once the new one is saved. A sound that this page didn't put in Drive can't be deleted by it: that one leaves the beat and stays in your folder.
- **Volume** on a computer: the button at the bottom right opens a slider, and the browser remembers it. An iPhone only has its own buttons for that.
- **The strip of meters** shows the waveform, the spectrum, the stereo picture and the loudness (LUFS, as ITU-R BS.1770 has it) of the open beat. It needs the whole sound, so a beat of more than 64 MB on a phone, or 160 MB on a computer, waits for a tap on the strip. A beat that wasn't fetched ahead comes from Drive twice the first time: once to hear it, once for the meters. A 3 minute FLAC is 20 to 35 MB each time.
- **An FL Studio project** (`.flp`) that you drop in with the sound stays on your PC, unless you tick **Let friends download the project**.
- **A sound under Files** has **Move to Tunes**, also one you put in the folder by hand. Sounds you drop on another tab still go to Files.

In Drive a beat is its sound files, one small `.tune.json` beside the first of them with the title, category, tempo, key and versions, and what you add yourself: a `.cover.jpg` (and a `.cover.gif` or `.cover.webp` when it moves), a `.notes.json` for comments, the project. The order you gave them is one file for all, `order.tune.json`; without it they stand newest first. Google stops handing out a file for a while when it was loaded too often, and a big WAV gets there sooner than an MP3.

`docs/tunes.js` holds this tab and only loads when somebody opens it. `build.mjs` makes it, along with `docs/index.html`.

## The player

Swipe up or down for the next or the previous clip. With a mouse, scroll below the picture, and on a keyboard use ↑ and ↓. Over YouTube's own picture a swipe or a scroll goes to YouTube, so start below it. The gear holds speed, subtitles, sound, YouTube's quality and the download.

## Your note and comments

On the owner page, the pencil beside a clip's title opens both. The note is a line under the title. A comment belongs to the moment the clip was at when you tapped the pencil: it gets a mark on the play bar, and its words show when playback gets there, or when somebody points at the mark or taps it. The same sheet lists your comments, to change or remove them. Everybody with the page can read them, and only you can write unless you open a clip to visitors (below). Both are in one small file next to the clip. Its words are repeated in the file's description, which comes with the list of files, because Google sometimes stops handing over the contents of files to a browser for a while. The speech bubble under the play bar puts one at this moment, also in full screen, and **C** on a keyboard does the same.

### Comments by visitors

In **Edit**, **Make comments public** lets anyone write at that clip or beat, without a name. It is off until you switch it on. A comment shows right away. Links, repeats and floods are refused. As the owner you see what is new above your clips, and at a clip its number of comments opens the list, where you choose the ones to remove. Switched off again, visitors' comments are hidden and kept.

This needs `comments` in `docs/config.js`, the address of a small server with a database of its own. Without it the switch isn't there, and when that server is down or over its free limit, clips play as ever.

## The YouTube version

A clip that is on YouTube too plays from there. When YouTube can't play it, the page says why and goes to your own file in Drive by itself, and **Try YouTube** at the bottom left goes back. **Download** under the gear always gives your own file. Your page's own buttons work both, and subtitles stand below YouTube's picture, because YouTube allows nothing over it.

YouTube picks the quality itself, by the size of the picture and the connection, and ignores what a page asks for. So the picture is as big as the page allows, and full screen gets the most. **Quality** under the gear shows what YouTube plays, and brings up YouTube's own buttons with its quality menu. They go when the mouse leaves the picture, and YouTube keeps your choice in that browser. **Clean view** in the same place puts them away too. On an iPhone only the iPhone's own player gets the whole screen, without your buttons and comments. YouTube's full screen button in the picture opens it at once. So the page's own button isn't there on an iPhone while YouTube plays. Held sideways, the page fills itself with the picture and keeps them. A new upload starts in low quality until YouTube has made the rest. For the first hour the page says so under the title, for as long as YouTube has no 4K version. **Check again** looks once more.

Drive holds a clip back for a while when it was loaded too often, so nothing of the video comes from Drive while YouTube plays. Posting from the page sets it up. For a clip you posted yourself, tap the pencil, open **YouTube link** and paste it. The video has to be public or unlisted.

## Changing the page

`docs/index.html` is made from other files, so don't edit it by hand. Change `docs/page.html`, `docs/style.css` or the `.mjs` files, then run `npm install --no-save esbuild@0.28.2` (once) and `node build.mjs`, and commit `docs/index.html` along with them. What visitors get is pressed: the same code without the spaces and long names that only people need, a fifth less to send. A new `.mjs` file also goes on the `MODULES` list in `build.mjs`.

The page behind "made with cupid.js", `docs/about/index.html`, is made too: from `about/` (React, Tailwind, GSAP and Lenis, and three.js for the 3D film in `docs/about/film.js`). Change the files there, then run `pnpm install` and `pnpm run build` in that folder.

A clip that starts dark gets a brighter frame as its cover. The first browser of yours that finds one saves it as a small `.cover.jpg` beside the clip, so nobody else has to load the clip for it.

A clip somebody opens is kept in their browser, in pieces, so playing or seeking it again doesn't ask Drive. It stays as long as their tab does. The next visit clears it if they were away for more than 30 minutes. `docs/media-worker.js` does the keeping: raise the number after its name in `docs/player.mjs` with every change to it. Add `&stats` to a clip's link to see whether it came from Drive or from the browser.

## If something goes wrong

- **See what happened:** open **Tools > Scripts > Script Log** in OBS. It names every clip that was saved. **Open the log** beside the script tells what happened to each one after that.
- **Send a clip without the page:** run `node uploader/upload.mjs "C:\full\path\to\clip.mp4"` with its real path. It goes to Drive only, and its link lands on your clipboard.
- **The log says "run login again":** run `node uploader/upload.mjs login`. What is waiting goes on when you save the next clip or open OBS.
- **It slows your game down:** run the `--check` from step 8 and look at the speed. Or untick **Post every clip by itself** and upload after the game.
- **The page cannot load the clips:** check the three values in `docs/config.js` and the website limit on your key. Google can take a few minutes to apply a change.
- **You moved this folder:** remove the script in OBS and add it again.

## Remove a clip

Delete it on the page, or open the `clip-drop` folder in Google Drive and move it to the trash. It leaves your page. The old link can still work until you also delete it forever from Drive's trash.
# clip-drop
