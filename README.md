# VINZZSTAR Baileys Custom (`@whiskeysockets/baileys` v7.0.0)

Dokumentasi lengkap **arsitektur, logika, dan alur kerja** bot WhatsApp berbasis `@whiskeysockets/baileys` v7.0.0 yang telah dimodifikasi, beserta struktur file uji (`index.js`, `settings.js`, `command.js`).

---

## 1. Diagram Alur Utama Bot

```mermaid
flowchart TD
    A["npm start (node --watch index.js)"] --> B["index.js: Load settings.js & command.js"]
    B --> C["makeWASocket() di Socket/index.js"]
    C --> D["Tampilkan Watermark VINZZSTAR + Smart Brain checkDependencies()"]
    D --> E{"Creds sudah registered?"}
    E -- Belum --> F["requestPairingCode(settings.botNumber) Anti-Reconnect"]
    F --> G["User masukkan kode pairing -> pair-success -> open"]
    E -- Sudah --> G
    G --> H["Socket siap (sock.getVpsIp, sock.getSenderPhone, dll aktif)"]
    H --> I["messages-recv.js menerima pesan masuk"]
    I --> J["resolveSenderPhone(): deteksi msg.senderPhone (bukan JID/LID)"]
    J --> K["messages.upsert -> handleCommand(sock, msg, settings)"]
    K --> L["Ekstrak teks / tombol yang diklik -> cocokkan prefix & cmd"]
    L --> M["sock.sendMessage() -> generateWAMessageContent()"]
    M --> N["buildInteractiveMessageContent + applyTextStyle + buildCombinedContextInfo"]
    N --> O["relayMessage() + getInteractiveAdditionalNodes() (<biz>)"]
    O --> P["Terkirim ke WhatsApp Biasa & Bisnis"]
```

---

## 2. Alur Logika Lengkap per Tahap

### Tahap 1: Startup & Smart Brain (`Socket/index.js` & `Utils/smart-brain.js`)
1. Saat `makeWASocket(config)` dipanggil dari `index.js`:
   - `printVinzzstarWatermark()` mencetak kotak besar berwarna putih terang bertuliskan **VINZZSTAR** (sekali per proses, kecuali `silentWatermark: true`).
   - `checkDependencies()` memeriksa seluruh package inti (`@hapi/boom`, `pino`, `ws`, `protobufjs`, `libsignal`, `lru-cache`, `p-queue`, `async-mutex`, `music-metadata`, `@cacheable/node-cache`) serta package opsional (`qrcode-terminal`, `jimp`, `sharp`, `link-preview-js`).
   - Jika `autoInstallMissingPackages: true` diaktifkan dan ada package inti yang hilang, `installPackage()` otomatis menjalankan `npm install <pkg>` sebelum bot crash.
   - Helper custom langsung ditempelkan ke instance `sock`: `sock.getVpsIp`, `sock.getVpsInfo`, `sock.getSenderPhone`, `sock.toSmallCaps`, `sock.toGraySmallCaps`, `sock.ensurePackage`, dan `sock.smartImport`.

### Tahap 2: Koneksi & Pairing Code Anti-Reconnect (`index.js` & `Socket/socket.js`)
1. `index.js` memuat sesi dari `settings.sessionDir` via `useMultiFileAuthState`.
2. Jika `!sock.authState.creds.registered`, `index.js` langsung memanggil `sock.requestPairingCode(settings.botNumber)` tanpa meminta input ulang di terminal.
3. Di dalam `Socket/socket.js`:
   - Nomor dibersihkan dari karakter non-angka (`replace(/[^0-9]/g, '')`).
   - Flag `isPairingInProgress = true` diaktifkan dan `clearTimeout(qrTimer)` dipanggil.
   - `await waitForSocketOpen()` memastikan WebSocket benar-benar terbuka sebelum node `link_code_companion_reg` dikirim.
   - Saat server mengirim event `pair-device` dan `refNodes` habis, `genPairQR` mengecek `if (isPairingInProgress || authState.creds.pairingCode) return;` sehingga koneksi **tidak diputus/reconnect** sambil menunggu user memasukkan kode pairing.
   - Begitu `pair-success` diterima, `isPairingInProgress` direset ke `false`.
4. Jika koneksi terputus (`connection === 'close'`) selain `DisconnectReason.loggedOut`, `index.js` otomatis memanggil `startBot()` kembali.

### Tahap 3: Hot-Reload Tanpa Restart (`index.js` & `package.json`)
1. `index.js` menggunakan `fs.watchFile` (polling 300ms) pada `command.js` dan `settings.js`.
2. Setiap kali file disimpan, `import(\`${file}?update=${Date.now()}\`)` memuat ulang modul dengan cache-busting secara instan tanpa memutus sesi WhatsApp.
3. `package.json` juga memakai `"start": "node --watch index.js"` sebagai pengaman jika file inti lain berubah.

### Tahap 4: Penerimaan Pesan & Deteksi Nomor HP (`Socket/messages-recv.js` & `Utils/phone-detector.js`)
1. Setiap pesan masuk di `messages-recv.js` melewati `resolveSenderPhone(msg, signalRepository?.lidMapping)` sebelum `upsertMessage()`.
2. Logika urutan deteksi nomor HP murni (bukan JID/LID):
   - Mengecek `key.participantPn`, `key.senderPn`, `key.remoteJidAlt`, `key.participant`, dan `key.remoteJid`. Jika berupa PN (`@s.whatsapp.net`), angka murni langsung diekstrak oleh `extractPhoneNumber()`.
   - Jika pengirim menggunakan LID (`@lid`), fungsi memanggil `await lidMapping.getPNForLID(lidCandidate)` lalu mengekstrak nomor HP-nya.
   - Hasil disimpan ke `msg.senderPhone` (misalnya `'6281234567890'`).
3. Di `command.js`, input command dibaca dari berbagai tipe pesan:
   - Teks biasa (`conversation`), teks extended (`extendedTextMessage.text`), caption media (`imageMessage.caption`, `videoMessage.caption`).
   - Klik tombol `buttonsMessage` (`buttonsResponseMessage.selectedButtonId`).
   - Klik item `listMessage` (`listResponseMessage.singleSelectReply.selectedRowId`).
   - Klik tombol `interactiveMessage` / `carousel` (`interactiveResponseMessage.nativeFlowResponseMessage.paramsJson` -> `JSON.parse(resp).id`).

### Tahap 5: Pembentukan Pesan Keluar (`Utils/messages.js`, `Utils/interactive-builder.js`, `Utils/text-format.js`, `Utils/thumbnail-utils.js`)
Saat `sock.sendMessage(jid, content, options)` dipanggil:
1. `generateWAMessageContent()` memanggil `buildInteractiveMessageContent(message, options, prepareWAMessageMedia)`.
2. **Pemformatan Teks (`text-format.js`)**:
   - `toSmallCaps(text)` mengubah huruf `A-Z`/`a-z` menjadi Unicode Small Caps (`ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ`) sambil menjaga URL tetap utuh.
   - `applyTextStyle(text, options)` membaca `grayText` & `grayMode` (`'none'` | `'mono'` | `'codeblock'` | `'quote'`).
3. **Pembuatan Thumbnail & Context (`thumbnail-utils.js` & `buildCombinedContextInfo`)**:
   - Jika `thumbnail: 'date'` → `createDateThumbnail()` membuat PNG pure-JS (`zlib.deflateSync` + CRC32) berisi tanggal & waktu WIB.
   - Jika `addressThumbnail: '...'` → `createAddressThumbnail()` membuat PNG pure-JS berisi alamat.
   - Jika `thumbnail` berupa `Buffer` / path file (`image.jpg`) / URL → `resolveThumbnailBuffer()` memuat gambar tersebut ke `contextInfo.externalAdReply`.
   - Jika `forwardNewsletter` diisi → `contextInfo.forwardedNewsletterMessageInfo` + `isForwarded: true` + `forwardingScore: 999` digabung ke `contextInfo` yang sama (mendukung forward saluran + button + thumbnail dalam 1 pesan).
4. **Pemilihan Tipe Pesan Interaktif (`interactive-builder.js`)**:
   - **`cards` / `carousel`** → `viewOnceMessage.message.interactiveMessage.carouselMessage`. Setiap kartu otomatis mengunggah media (`image` / `video`, atau fallback PNG jika kosong) dengan `hasMediaAttachment: true` dan `nativeFlowMessage` per kartu.
   - **`interactiveButtons` / `nativeButtons`** → `viewOnceMessage.message.interactiveMessage.nativeFlowMessage` (mendukung `reply`, `url`, `call`, `copy`, `select`, `catalog`, `reminder`, `location`). Jika `compact: true`, `messageParamsJson` diisi `bottom_sheet.in_thread_buttons_limit`.
   - **`sections`** → `listMessage`.
   - **`buttons`** → `buttonsMessage` (`ButtonV2`) dengan `viewOnce: true`. Jika `locationHeader` diisi, otomatis mengatur `headerType: 6` dan `locationMessage.jpegThumbnail` (menghasilkan 1 pesan dengan thumbnail di atas, teks di tengah, gap di bawah bubble, dan tombol samping-sampingan).
   - **`templateButtons`** → `templateMessage.hydratedTemplate`.

### Tahap 6: Injeksi Stanza XMPP di `relayMessage` (`Socket/messages-send.js`)
Sebelum `sendNode(stanza)` dijalankan:
1. `relayMessage` memanggil `getInteractiveAdditionalNodes(message)` untuk menyisipkan node `<biz>` jika belum ada di `additionalNodes`:
   - `buttonsMessage` → `<biz><interactive type="native_flow" v="1"><native_flow v="9" name="mixed"/></interactive></biz>`
   - `interactiveMessage` (non-carousel) → `<biz><interactive type="native_flow" v="1"><native_flow v="9" name="mixed"/></interactive></biz>`
   - `carouselMessage` → `<biz><interactive type="native_flow" v="1"><native_flow v="9" name="<button_kartu_pertama>"/></interactive></biz>` (misalnya `quick_reply`)
   - `listMessage` → `<biz><list v="2" type="product_list"/></biz>`
   - `templateMessage` → `<biz><hsm tag="AUTHENTICATION" category=""/></biz>`

---

## 3. Catatan Penting Teknis (Wajib Diingat)

1. **`buttonsMessage` dengan `locationHeader` (`headerType: 6`)**:
   - Hanya gunakan tombol **`type: 1`** (`{ id, text }`). Jangan mencampur tombol `type: 2` (`single_select`) di dalam `buttonsMessage`, karena WhatsApp Android akan menampilkan *"Versi WhatsApp Anda tidak mendukung pesan ini"*.
   - Jangan menambahkan `{ tag: 'bot', attrs: { biz_bot: '1' } }` pada `buttonsMessage`, karena dapat menyebabkan pesan ditolak oleh server WhatsApp.
2. **`carouselMessage` (`.gulir`)**:
   - Setiap kartu wajib memiliki media (`hasMediaAttachment: true` dengan `imageMessage` atau `videoMessage`) agar dirender oleh WhatsApp.
3. **Font Small Caps di `settings.js`**:
   - `smallCaps: true` dan `grayMode: 'none'` menghasilkan teks small caps bersih tanpa garis quote `>` maupun blok terang.

---

## 4. Daftar Fitur & Command Uji

| Command | Fungsi |
| :--- | :--- |
| `.menu` / `.tes` | 1 pesan `ButtonV2` (`locationHeader` `image.jpg` + tanggal, teks small caps, gap, dan 2 button `type: 1` `ᴄᴇᴋ ɪᴘ` & `ɢᴜʟɪʀ`) |
| `.gulir` / `.carousel` | Pesan carousel (geser ke samping) dengan gambar `image.jpg` di setiap kartu |
| `.list` | List message dengan `sections` & `rows` |
| `.btn` | Legacy buttons mode compact |
| `.alamat [teks]` | Pesan dengan thumbnail PNG alamat dinamis |
| `.abu [teks]` | Pesan teks small caps + thumbnail `image.jpg` |
| `.ip` | Info lengkap Public IP, Local IP, ISP, Org/ASN, Lokasi, Timezone, OS, Node.js, CPU, RAM, & Uptime VPS |
| `.cek` | Deteksi nomor HP pengirim murni (bukan `@s.whatsapp.net` / `@lid`) |

---

## 5. Struktur File

### Root Workspace
- `package.json` — Konfigurasi ESM & `"start": "node --watch index.js"`
- `settings.js` — Pengaturan `botNumber`, `ownerNumber`, `botName`, `prefix`, `sessionDir`, `smallCaps`, `grayMode`, `newsletter`
- `index.js` — Startup socket, pairing code otomatis, auto-reconnect, & hot-reload `command.js` / `settings.js`
- `command.js` — Handler seluruh command pengujian
- `image.jpg` — Gambar lokal untuk thumbnail menu, pesan, dan carousel

### Modifikasi di `node_modules/@whiskeysockets/baileys/lib/`
- `Utils/vinzzstar-ui.js` — Watermark `VINZZSTAR` kotak putih besar & formatter log
- `Utils/smart-brain.js` — Deteksi & auto-install package yang kurang
- `Utils/vps-info.js` — Pembaca IP publik/lokal, ISP/Geo, & spesifikasi server VPS
- `Utils/text-format.js` — `toSmallCaps`, `toGraySmallCaps`, `applyTextStyle`
- `Utils/thumbnail-utils.js` — Generator PNG pure-JS (tanggal/alamat) & `buildExternalAdReply`
- `Utils/phone-detector.js` — `extractPhoneNumber` & `resolveSenderPhone` (LID → PN)
- `Utils/interactive-builder.js` — Builder semua tipe button, `locationHeader` (`ButtonV2`), carousel, & `getInteractiveAdditionalNodes`
- `Utils/messages.js` & `Utils/index.js` — Integrasi builder & ekspor modul
- `Socket/messages-send.js` — Injeksi `additionalNodes` di `relayMessage`
- `Socket/messages-recv.js` — Pengisian otomatis `msg.senderPhone` pada pesan masuk
- `Socket/socket.js` — Pairing code anti-reconnect
- `Socket/index.js` — Inisialisasi watermark, smart brain, & helper method pada `sock`

---

## 6. Cara Menjalankan

1. Isi `botNumber` dan `ownerNumber` di `settings.js` (format kode negara tanpa `+`, contoh: `'6281234567890'`).
2. Pastikan `image.jpg` tersedia di folder root.
3. Jalankan:
   ```bash
   npm start
   ```
4. Masukkan kode pairing yang muncul di terminal ke WhatsApp (*Perangkat Tertaut → Tautkan dengan Nomor Telepon*).
