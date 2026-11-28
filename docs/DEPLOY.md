# Render дээр байршуулах (Deploy to Render)

FIREWATCH UB нь нэг Node вэб үйлчилгээ (Express API + бэлэн React апп). Тохиргоо нь `render.yaml` файлд бэлэн байгаа тул Render үүнийг шууд уншина.

## 1. GitHub дээр тавих
Render зөвхөн Git репозиторооос байршуулдаг.

```powershell
git init
git add .
git commit -m "FIREWATCH UB 2.2.0"
```

GitHub дээр шинэ репо үүсгээд (жишээ нь `firewatch-ub`), түүний хуудсанд гарсан `git remote add origin …` болон `git push -u origin main` командуудыг ажиллуулна.
`.gitignore` нь `node_modules`, `dist`, `.env`, `data/` (SQLite) зэргийг репод оруулахгүй.

## 2. Render дээр Blueprint үүсгэх
1. https://render.com руу GitHub-аараа нэвтэрнэ.
2. **New → Blueprint** → репогоо сонгоно.
3. Render `render.yaml`-ийг уншиж `firewatch-ub` нэртэй үйлчилгээ санал болгоно → **Apply**.
4. Build 3–5 минут явна:
   - build: `npm ci --include=dev && npm run build`;
   - start: `npm run start:prod`.
5. Бэлэн болмогц хаяг гарна: `https://firewatch-ub.onrender.com` (нэр давхцвал Render өөр нэр өгнө).

`/api/health` нь эрүүл мэндийн шалгалт. Render үүгээр апп ажиллаж байгааг шалгадаг.

## 3. Нууц түлхүүрүүд (заавал биш)
Render → үйлчилгээ → **Environment** хэсэгт:

| Түлхүүр | Юунд | Заавал уу |
|---|---|---|
| `ADMIN_TOKEN` | Админ/бичих API. Render автоматаар санамсаргүй утга үүсгэнэ | Автомат |
| `GEMINI_API_KEY` | AI тайлбар. Байхгүй бол апп түүнгүйгээр ажиллана | Үгүй |
| `FIRMS_MAP_KEY` | NASA хиймэл дагуулын галын цэгийн давхарга (үнэгүй түлхүүр) | Үгүй |

Түлхүүрүүд зөвхөн серверт байна, хөтөч рүү хэзээ ч илгээгдэхгүй. Репод **хэзээ ч** бүү оруул.

## 4. Үнэгүй төлөвлөгөөний онцлог
- **Унтдаг**: 15 минут хэн ч ороогүй бол унтана. Дараагийн анхны зочин ~1 минут хүлээнэ. Ангид үзүүлэхээс өмнө нэг удаа нээгээд сэрээж аваарай.
- **Түр диск**: SQLite файл deploy/restart бүрт шинэчлэгдэнэ. Одоогоор бодит дуудлагын өгөгдөл байхгүй тул асуудалгүй. Байнгын хадгалалт хэрэгтэй бол төлбөртэй төлөвлөгөө + Disk (`/var/data`) аваад `FIREWATCH_DB_PATH=/var/data/firewatch.sqlite` болгоно.
- **Бүс**: `singapore` (Улаанбаатарт хамгийн ойр Render бүс).
- **Шинэчлэх**: GitHub руу `git push` хийх бүрт Render автоматаар дахин байршуулна (`autoDeploy: true`). PWA шинэ хувилбарыг "Шинэчлэх" мэдэгдлээр санал болгоно.

## 5. Шалгасан зүйлс (2026-11-28)
Render-ийн build-ийг цэвэр хуулбар дээр (`node_modules`, `dist`-гүй) яг адилхан ажиллуулж, `PORT`-оор эхлүүлэв.

| Шалгалт | Үр дүн |
|---|---|
| `/`, `/api/health`, `/robots.txt`, `/sw.js`, `/manifest.webmanifest` | 200 |
| `/api/weather` | 200, Open-Meteo-оос шууд |
| JS | Brotli шахалттай |
| e2e тест | 16/16 давсан |
