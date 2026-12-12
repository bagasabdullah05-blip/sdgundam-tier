# SD Gundam G Generation ETERNAL — Database, Tier List, Kalkulator & Team Builder

Web database fan-made untuk **SD Gundam G Generation ETERNAL** (gameplay & damage
mengikuti kalkulator Soshage, termasuk SSP), dengan tier list dan team builder visual.

## Fitur

- **Database** unit, pilot, supporter (kapal), option part/mod, character skills, dan abilities — semua bisa difilter (rarity, kelas Attack/Support/Defend, jenis senjata Physical/Beam/Special, **tag**, **series**, SSP) dan di-sortir per kolom.
- **Kalkulator damage** terpisah (`calculator.html`) dengan engine damage port 1:1 dari Soshage.
- **Tier list**: damage per senjata, unit (senjata terbaik), kegunaan komposit, pilot, dan gain SSP — berdasarkan skenario baku Soshage (weapon Lv5, LB3, SP+SSP aktif, vs Dummy).
- **Build Team visual**: supporter/kapal dipilih dari popup bergambar (hanya UR, dengan Tag/Series), slot unit/pilot/senjata/Option Part/LB bisa diganti per slot dari popup bergambar, urutan serangan 1–5 bisa digeser (drag & drop), dan damage dihitung **berurutan** — debuff slot sebelumnya (mis. DEF Down) menempel ke slot berikutnya; debuff sama tidak menumpuk (diambil terkuat), beda jenis menumpuk. Auto Build tetap tersedia untuk mengisi slot.
- **Musuh target**: selain Dummy, damage bisa dihitung vs musuh stage asli (stat tetap per level stage) dari kategori Main Stages / Story Events / Tower, termasuk event story terbaru.
- Semua list memakai **pagination** (50 data/halaman) agar ringan.

## Cara menjalankan

Butuh server lokal (jangan dibuka lewat `file://` karena data dimuat via `fetch`):

```bash
python -m http.server 8000
```

Lalu buka <http://127.0.0.1:8000/index.html>.

## Struktur

| File | Isi |
|---|---|
| `index.html` / `app.js` | SPA utama (database, tier, build team) |
| `engine.js` | Port engine damage/stats/trait Soshage |
| `calculator.html` / `calculator.js` | Kalkulator damage |
| `data/slim.json` | Data browser ringkas (unit, pilot, supporter, mod, tag, series) |
| `data/enemies.json` | Musuh per stage (Main Stages, Story Events, Tower) |
| `tiers.json`, `tierlist_damage.json/.csv` | Hasil hitung tier list |
| `grab_data.py`, `grab_details.py`, `grab_enemies.py` | Mengambil data dari API publik Soshage |
| `build_slim.py`, `build_tiers.mjs`, `build_tierlist.mjs`, `build_usefulness.mjs` | Mengolah data mentah menjadi file di atas |

Folder `data/raw/` (data mentah hasil grab, ±145 MB) sengaja tidak diupload —
bisa dibuat ulang kapan saja dengan menjalankan script grab di atas.

## Sumber data & catatan

Data diambil dari API publik Soshage (fansite `soshage.com/ggetapi`). Proyek ini
untuk referensi/pribadi dan tidak berafiliasi dengan Bandai Namco. Semua judul
game, nama unit, dan aset terkait adalah merek dagang pemiliknya masing-masing.
