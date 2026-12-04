⚡ VINZZSTAR Baileys

<p align="center">
  <img src="https://img.shields.io/badge/VINZZSTAR-BAILEYS-white?style=for-the-badge&logo=whatsapp&logoColor=black" />
  <img src="https://img.shields.io/badge/Version-7.0.1-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Node.js-ESM-green?style=for-the-badge&logo=node.js" />
  <img src="https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge" />
</p><p align="center">
  <b>Enhanced WhatsApp Web API Library</b><br>
  A customized Baileys library with advanced messaging features and additional utilities.
</p>---

✨ About

VINZZSTAR Baileys adalah library WhatsApp Web API berbasis "@whiskeysockets/baileys" yang telah dimodifikasi dan dikembangkan dengan berbagai fitur tambahan untuk memberikan pengalaman pengembangan bot WhatsApp yang lebih fleksibel.

Dilengkapi dengan sistem pairing, interactive messages, carousel, custom thumbnail, text styling, sender phone detection, dan berbagai utility tambahan.

🚀 Features

- Pairing Code System — Sistem koneksi WhatsApp menggunakan pairing code.
- Auto Reconnect — Menghubungkan kembali socket ketika koneksi terputus.
- Hot Reload — Memuat ulang konfigurasi dan command tanpa memutus sesi.
- Interactive Messages — Mendukung berbagai jenis pesan interaktif.
- Carousel Messages — Mengirim pesan berbentuk kartu yang dapat digeser.
- Custom Buttons — Dukungan tombol interaktif dan legacy buttons.
- List Messages — Mengirim pesan dengan sections dan rows.
- Custom Thumbnail — Thumbnail dari URL, Buffer, file lokal, tanggal, dan alamat.
- Text Styling — Small Caps dan berbagai format teks.
- Phone Detector — Mendeteksi nomor pengirim termasuk pemetaan LID ke PN.
- VPS Information — Mendapatkan informasi server dan jaringan.
- Smart Dependency Checker — Memeriksa dependensi yang dibutuhkan.
- Newsletter Context — Dukungan informasi forward newsletter.

📦 Installation

Install menggunakan NPM:

npm install @vinzzstarid/baileys

Atau clone repository:

git clone https://github.com/VinzzStar/vinzz-baileys.git

Masuk ke direktori:

cd vinzz-baileys

Install dependencies:

npm install

💻 Basic Usage

Contoh penggunaan dengan JavaScript ESM:

import makeWASocket, {
  useMultiFileAuthState
} from '@vinzzstarid/baileys'

const { state, saveCreds } =
  await useMultiFileAuthState('./session')

const sock = makeWASocket({
  auth: state,
  printQRInTerminal: false
})

sock.ev.on('creds.update', saveCreds)

sock.ev.on('connection.update', (update) => {
  const { connection } = update

  if (connection === 'open') {
    console.log('WhatsApp Connected!')
  }

  if (connection === 'close') {
    console.log('Connection Closed!')
  }
})

sock.ev.on('messages.upsert', async ({ messages }) => {
  const msg = messages[0]

  if (!msg.message || msg.key.fromMe) return

  const jid = msg.key.remoteJid

  await sock.sendMessage(jid, {
    text: 'Hello from VINZZSTAR Baileys!'
  })
})

🎨 Interactive Message Support

VINZZSTAR Baileys menyediakan dukungan berbagai format pesan:

Message Type| Support
Text Message| ✅
Image & Video| ✅
Buttons Message| ✅
Interactive Buttons| ✅
Carousel Message| ✅
List Message| ✅
Template Buttons| ✅
Thumbnail Context| ✅
Newsletter Context| ✅

🛠️ Custom Utilities

Beberapa helper tambahan yang tersedia:

Utility| Description
"sock.getVpsIp()"| Informasi IP VPS
"sock.getVpsInfo()"| Informasi server VPS
"sock.getSenderPhone()"| Deteksi nomor pengirim
"sock.toSmallCaps()"| Mengubah teks menjadi Small Caps
"sock.toGraySmallCaps()"| Format Gray Small Caps
"sock.ensurePackage()"| Memastikan package tersedia
"sock.smartImport()"| Helper dynamic import

📂 Project Structure

vinzz-baileys/
├── WAProto/
├── lib/
│   ├── Socket/
│   ├── Utils/
│   └── index.js
├── engine-requirements.js
├── package.json
├── tsconfig.build.json
└── LICENSE

⚙️ Requirements

- Node.js sesuai persyaratan engine package.
- NPM.
- Koneksi internet.
- Akun WhatsApp untuk proses linking perangkat.

⚠️ Disclaimer

VINZZSTAR Baileys merupakan proyek independen yang dikembangkan berdasarkan Baileys.

Proyek ini tidak berafiliasi, disponsori, atau didukung secara resmi oleh WhatsApp maupun Meta.

Gunakan library ini secara bertanggung jawab dan patuhi ketentuan layanan WhatsApp.

📜 License

Distributed under the MIT License.

See "LICENSE" (./LICENSE) for more information.

---

❤️ Credits

Developed & Modified by VINZZSTAR

GitHub: "@VinzzStar" (https://github.com/VinzzStar)

Repository: "vinzz-baileys" (https://github.com/VinzzStar/vinzz-baileys)

<p align="center">
  <b>© 2026 VINZZSTAR — All Rights Reserved.</b>
</p>
