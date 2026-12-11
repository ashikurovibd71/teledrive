# Android Automation Guide (MacroDroid & Tasker)

> **Important Technical Note:** Web browsers cannot continuously monitor Android Gallery folders in the background. TeleVault solves this cleanly by integrating external Android automation apps (**MacroDroid** or **Tasker**) that watch local folders and upload new photos to TeleVault over HTTPS.

## Prerequisites

1. Deploy TeleVault on an HTTPS domain (or reachable LAN address).
2. Open **Automation → Register Device** in the TeleVault dashboard.
3. Copy the generated **`X-Device-Key`** (shown once, format `tv_dev_...`).

---

## Endpoint Specification

- **URL:** `POST https://your-domain.com/api/v1/uploads/automatic`
- **Header:** `X-Device-Key: tv_dev_your_key_here`
- **Body Type:** `multipart/form-data`
  - `file` *(required)*: The image file binary.
  - `source` *(optional)*: `ANDROID_MACRODROID` or `ANDROID_TASKER`.
  - `deviceId` *(optional)*: Your registered device UUID.
  - `idempotencyKey` *(recommended)*: Unique deterministic identifier for the photo (e.g., `<filename>_<size_bytes>`) so retries never create duplicate jobs.

---

## Option A: MacroDroid Setup

1. Create a new Macro in **MacroDroid**.
2. **Trigger:**
   - Select **Files → File Operation**.
   - Event: **File Created** (or **Moved To**).
   - Folder: `/storage/emulated/0/DCIM/Camera` (repeat or add another trigger for `/storage/emulated/0/Pictures/Screenshots`).
   - File pattern: `*.jpg, *.jpeg, *.png, *.webp, *.heic`
3. **Constraints (Recommended):**
   - **Connectivity → Wi-Fi State → Connected** (prevents cellular data drain).
   - **Battery Level > 15%**.
4. **Actions:**
   - Add a **2-second Wait** action first (ensures Android finishes writing the photo file before reading it).
   - Add **Connectivity → HTTP Request**:
     - Method: `POST`
     - URL: `https://your-domain.com/api/v1/uploads/automatic`
     - Content Type: `multipart/form-data`
     - Headers: `X-Device-Key` = `tv_dev_...`
     - Form Data:
       - File parameter name: `file` → Select trigger file path (`[file_path]`)
       - Parameter `source` = `ANDROID_MACRODROID`
       - Parameter `idempotencyKey` = `[file_name]_[file_size]`
5. Disable Android battery optimization for MacroDroid so background triggers run reliably.

---

## Option B: Tasker Setup

1. Open **Tasker** and create a **Profile → Event → File → File Modified** (or **File Closed**).
   - File/Directory: `DCIM/Camera`
2. Add a **State → Net → Wifi Connected** constraint to restrict backups to Wi-Fi.
3. In the linked **Task**:
   - Action 1: **Task → Wait** `2 seconds`.
   - Action 2: **Net → HTTP Request**:
     - Method: `POST`
     - URL: `https://your-domain.com/api/v1/uploads/automatic`
     - Headers: `X-Device-Key:tv_dev_...`
     - File To Send: `%evtprm1` (Multipart field name `file`)
     - Body / Form Fields:
       - `source=ANDROID_TASKER`
       - `idempotencyKey=%evtprm1_%filesize`
4. Exclude Tasker from Android Doze / Battery Optimization in Android System Settings.
