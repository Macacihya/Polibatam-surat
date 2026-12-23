import multer from "multer";
import path from "path";

const FILE_SIZE = 50 * 1024 * 1024; // 50MB

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".txt",
  ".csv",
]);

const storageFile: multer.StorageEngine = multer.diskStorage({
  destination: "public/",
  filename: (_req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname).toLowerCase());
  },
});

export const UploadDocument = multer({
  storage: storageFile,
  limits: {
    fileSize: FILE_SIZE,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return cb(new Error(`Tipe berkas ${ext || "(tanpa ekstensi)"} tidak diizinkan.`));
    }
    cb(null, true);
  },
});
