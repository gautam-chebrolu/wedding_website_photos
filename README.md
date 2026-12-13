# Through your eyes — wedding photos

A separate vanilla HTML/CSS/JavaScript guest app. Each normalized US phone number
gets 25 photos by default, including numbers absent from the RSVP list. There are
no passwords, QR codes or verification texts. All submissions feed one album;
only organizer-approved photos are visible to other guests. SMS enrollment and
RSVP data are unaffected.

The backend is maintained in `wedding_messaging`; this frontend does not import
its source or npm packages. Firebase Hosting rewrites `/api/**` to the existing
`messagingApi` function. The website's Pictures page links to this app. MMS remains
available and spends the same per-phone allowance as browser uploads. Every
successfully saved text attachment counts as one photo. Older saved MMS photos
are linked and counted automatically when the account is used or reviewed;
existing photos above the limit are preserved. An organizer can increase the
allowance if needed. Text senders do not have to register on the photo website.

## Included

The public **Memory table** at `/memories.html` shows the approved shared album
without phone entry or sign-in. Share that URL with friends and family. Instant
photos are scattered on a sage tabletop; the stored image’s existing frame,
signature and logo are displayed with no added frame or caption strip. Each photo
keeps its original proportions, including landscape photos. Drag with a finger or mouse and
double-tap/double-click to focus. Each print also has an open button. Keyboard
users can press Enter to open, arrow keys to move, and Escape to close; the focused
viewer offers previous/next controls. Each visitor’s arrangement is saved only in
their browser, with **Scatter again** to reset it. Phone and desktop layouts reflow
to fit the screen. **More memories** pages through the entire approved collection;
**Refresh** picks up new approvals and removes photos no longer shared. Photos are
loaded as thumbnails until opened. The public page does not cache photo bytes for
offline use. **Share album** uses the native share sheet where supported, with a
copyable link as a fallback.

The photo app’s **Album** tab opens this same memory table inside the persistent
app navigation. The large heading is removed, and embedded mode hides the public
page’s masthead and footer so the table fills the available space. Returning to
Album reloads the approved feed while keeping the visitor’s saved arrangement.

The same organizer **Show approved photos** switch controls both the guest album
and this public page. Pending, rejected and deleted images remain unavailable
through the public API, including direct file URLs. Captions appear alongside
their approved photos; phone numbers, uploader records, storage paths and guest
tokens are excluded. Deploy the messaging API changes before the photo frontend.

The camera screen starts with a sage-green instant-camera illustration. Tapping
the illustration or **Open camera** opens a full-screen in-browser camera with
an 88 px PG-logo shutter, large available-shot counter, and a sage-and-gold
viewfinder border. Preview and capture share the same wider 4:5 portrait crop,
including when the device is held landscape. Close, rear/front switching and an
icon-only light toggle are available where supported.
It requests camera permission only when opened, never microphone access.
Tracks stop on close, editing,
tab navigation, sign-out and backgrounding. The native phone camera remains
an explicit fallback: its operating-system interface cannot be reskinned. Some
devices provide higher-resolution capture through the native fallback.

New selections start with **Disposable 400**, a film-inspired warm palette, gentle
grain, rolled highlights and subtle vignette, rather than an exact Kodak profile.
The on-device optimized base is kept separately until submission so re-editing
does not stack filters. Only the edited final JPEG is uploaded; old submissions
are unchanged. The darkroom now includes thumbnail looks, intensity, brightness,
contrast, saturation, warmth, highlights/shadows, fade, grain, vignette, crop/pan,
straighten, rotation/flip, before/after, undo/redo and captions. Look changes apply
to saved pixels, not just CSS previews. Touch dragging adjusts the crop.

Camera, Selected, My photos and Album have a persistent bottom navigation bar.
The live camera fills the viewport in portrait and landscape; the editor also
fits the current viewport. Photo collections and long tool panels scroll within
their own views. An in-app capture opens the editor directly while Camera stays
selected. **Keep this shot** immediately sends that shot for organizer approval,
then returns to Camera; other library selections are not sent along with it.
Kept shots cannot be edited or removed. If offline or sending fails, the kept shot
is saved under Selected with a Retry action, including after reopening the app.
Library photos keep the separate Selected/Share flow. Closing an unkept capture
leaves its draft in Selected. The camera scales to the space left
after controls, including in landscape and on shorter screens.

New browser photos have an instant-print white frame with a double-height writing
margin and a centered PG wedding-logo footer with extra white space below its
date/event line. The app header also uses the PG logo. Beneath the photo logo,
the capture date and event are baked into the final JPEG, such as
`11.21.26 | Wedding`. Live camera
photos use the shutter timestamp; library photos use embedded EXIF capture dates
when available. Unknown capture dates leave the date/event line blank, rather
than using the upload date. Date/event labels survive reset, undo, comparison and
re-editing. Labels use Raleigh/Durham time (`America/New_York`): November 19 from
4 pm is Haldi, November 20 from 5:45 pm is Sangeet, and November 21 from 6 am is
Wedding until 2 pm, then Reception. Other known dates show the date alone.
The editor opens in
**Sign & note**: draw with a finger, stylus or mouse on the lower margin,
or type a short signature. All handwriting and typed signatures use black ink.
Signatures support undo/redo and are baked into the final JPEG, so
they remain in moderation previews, the album and downloads. Filter changes and
cropping keep the signature in the frame. **Looks & adjust** puts filter
thumbnails and intensity first, followed by tonal adjustments; Crop remains its
own tab. The comparison button highlights **Before** or **After** to identify
the preview, and **Keep this shot** is a larger, persistent action.
Texted photos and existing uploads are unchanged.

The **Install app** button is available on mobile. Compatible browsers offer a
native installation prompt after the guest taps it; iPhone/iPad guests see
Safari Share > Add to Home Screen instructions. A dismissible suggestion appears
when installation is supported. Installed apps launch in standalone mode without
browser toolbars. Browsers control native prompt availability; this site cannot
force an automatic installation popup. No installation is required to take photos.

Library research informed the decision to extend the existing small Canvas
pipeline rather than add a large runtime editor:

| Option | Findings |
|---|---|
| [Pintura](https://pqina.nl/pintura/) | Complete mobile editor with vanilla integration; commercial license |
| [Filerobot](https://github.com/scaleflex/filerobot-image-editor) | Rich editor; even its vanilla adapter bundles React-related dependencies |
| [Jodit image editor](https://github.com/jodit/jodit-image-editor) | MIT, vanilla and no runtime dependencies; an option for future annotation tools |
| [glfx.js](https://github.com/evanw/glfx.js) | MIT WebGL effects engine, rather than a complete editing interface |

The [browser camera API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
requires HTTPS (or localhost) and user permission. Focus, light and camera
resolution vary by browser/device; the app captures the portrait crop from
the live video frame to match the viewfinder. Test actual Safari/Chrome devices before
distributing the new camera screen. Installation remains optional.

- Camera and multiple-photo selection, per-phone counter and shared album.
- Disposable camera UI, direct camera capture, film looks, tonal tools, crop/zoom/
  pan/straighten, undo/redo, comparison and captions.
- Optimized JPEGs (up to 2560 px on the longest edge), 640 px thumbnails and no
  retained full-size originals. The server validates and re-encodes submissions,
  stripping metadata, including GPS. Input selection is limited to 30 MB/40 MP;
  optimized uploads are limited to 4 MB.
- Native browser decoding with an on-demand bundled HEIC converter when needed.
  Some HEIC variants may still need conversion to JPEG on the phone. Real iPhone
  and Android acceptance checks are required before distributing the link.
- IndexedDB holds optimized selections and edit bases until shared/removed.
  Interrupted uploads resume in 512 KiB chunks on explicit Retry. Successful
  submissions use one slot; expired/canceled reservations release their slots.
- Installable PWA manifest/icons and cached application shell. Guests can reopen
  the app and prepare cached selections offline after joining once. They must
  keep/reopen the browser to upload; uploads do not run after it closes. Initial
  access and first-use HEIC conversion require a connection.
- Existing organizer Photos dashboard: review, delete, filter/search loaded
  pages, ZIP export up to 100 photos/100 MB per batch, collection dates and cap,
  default/per-phone allowances and guest-gallery switch.

Phone entry is the chosen honor-system identifier, not proof of number ownership.
Anyone who knows a number can reuse its allowance and view its contributions.
Phone numbers are omitted from the shared gallery. Tokens and upload-session URLs
are sensitive; no guest API response exposes Storage object paths or credentials.

## Local preview

Install this app's one development dependency and prepare its static files:

```powershell
cd D:\Scripting\wedding\wedding_photos
npm.cmd ci
npm.cmd test
npm.cmd run build
```

In one terminal run `npm.cmd run dev` from `wedding_messaging` (synthetic backend
and organizer dashboard, port 4311). In a second terminal run `npm.cmd run dev`
here. Open `http://127.0.0.1:4312` for the guest app and
`http://127.0.0.1:4311` for organizer review. This proxy only connects to the
loopback synthetic demo, never the deployed backend. Demo records/files disappear
when the backend exits. No actual texts are sent.

## Deployment and console setup

1. Keep the existing private Storage bucket and runtime **Storage Object Admin**
   access configured for messaging. The browser gets one narrowly scoped
   resumable session per reserved image; direct Firebase Storage rules can stay
   deny-all. No new secret, Firebase Authentication provider, or public bucket is
   needed. Google Storage's JSON upload endpoint handles browser CORS; the API
   and frontend remain same-origin through Hosting rewrites.
2. In Firebase Console, open the existing project → **Hosting**, then add another
   Hosting site with ID `priya-gautam-photos`. The local target mapping is already
   in `.firebaserc`. If that ID is unavailable, choose another and update this
   mapping and the website's Pictures link accordingly.
3. Add two Firestore composite indexes via **Firestore Database → Indexes →
   Composite → Create index**. Both use collection `photos`, scope Collection:
   `accountKey` Ascending + `createdAt` Descending; and `moderation` Ascending +
   `createdAt` Descending. Wait for them to finish building. Their source
   definitions are also in `wedding_messaging/firestore.indexes.json`.
4. Deploy the backend/dashboard from `wedding_messaging`:

   ```powershell
   npm.cmd run test:full
   npm.cmd run build
   npx.cmd firebase deploy --only "functions:messaging,hosting:messaging" --project wedding-website-backend-5a8df
   ```

5. Deploy this guest app from `wedding_photos`:

   ```powershell
   npm.cmd run build
   npx.cmd firebase deploy --only "hosting:photos" --project wedding-website-backend-5a8df
   ```

   The Firebase CLI can be run from the messaging checkout if it is not installed
   here: `..\wedding_messaging\node_modules\.bin\firebase.cmd deploy --only
   "hosting:photos" --project wedding-website-backend-5a8df` (one line).

6. In the organizer dashboard → **Photos → Browser photo album**, enter the title,
   check **Accept browser photo uploads**, check **Show approved photos…**, and
   save. Default: 25 per number across web and text, 20,000 photos total. Optional dates use
   your device's local time as labeled. Allowance overrides persist if the
   default changes. Rejection/deletion does not refund guest slots; increase a
   guest's total allowance explicitly when desired. Collection and gallery start
   disabled until you enable them. Existing approved MMS photos will be included
   when the shared gallery is enabled: review those records first.
7. Open `https://priya-gautam-photos.web.app`, join with your number, select/edit a
   photo and share. It should appear privately under Your contributions; approve
   it in the dashboard and verify another number sees it in the shared album.
   The gallery checks for new approvals every 20 seconds on its first page or
   immediately on Refresh. Closing the collection prevents new reservations;
   already-reserved uploads can finish within their one-hour reservation window.
   The public sharing link is `https://priya-gautam-photos.web.app/memories.html`.
   It opens without phone entry and respects the same gallery switch. Refresh
   the Memory table after changing approvals or gallery visibility.
8. Check real iPhone Safari and Android Chrome: camera permissions, HEIC/photo
   library, portrait orientation, rotate/crop/filter exports, airplane-mode retry,
   reopening, quotas across devices, and Share → Add to Home Screen on iPhone.
9. Deploy the wedding website through its existing GitHub/Vercel flow after the
   photo app is live. A ready-to-publish link is added to its Pictures page. Add
   `photos.priyagautam.com` through this Firebase Hosting site's custom-domain
   setup if desired; update the Pictures link after DNS is active.

The minute-by-minute recovery job clears expired reservations and temporary
objects. For cleanup after a crash/session written later than its reservation,
configure a Cloud Storage lifecycle Delete rule in the console for objects with
prefix `photo-incoming/` older than **1 day**. Do not apply it to `messaging-photos/`.
App retention also deletes optimized images and thumbnails when enabled. Storage
soft-delete/versioning policies may retain billed copies after deletion.

MMS files retain their existing storage behavior; optimized-only storage applies
to this browser app. Album usage reports cumulative bytes accepted, before
deletion/retention. Actual billed storage/traffic is visible in Google Cloud.

No cloud resource, production record, DNS or deployment is changed by building
locally. Build only copies the pinned HEIC decoder and creates app icons; there is
no bundler or framework. `public/` is the complete deployable frontend.
#   w e d d i n g _ w e b s i t e _ p h o t o s  
 #   w e d d i n g _ w e b s i t e _ p h o t o s  
 