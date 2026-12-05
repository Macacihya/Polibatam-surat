import fs from "fs";
import path from "path";
import QRCode from "qrcode";

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const BARCODE_DIR = path.join(PUBLIC_ROOT, "barcodes");

export interface BarcodePayloadData {
  nama: string;
  nik: string;
  judul_dokumen: string;
  nomor_surat?: string;
  tanggal_terbit?: string;
  tte_link?: string | null;
  document_id?: string;
}

export async function generateDocumentBarcode(
  input: BarcodePayloadData
): Promise<{
  payload: BarcodePayloadData;
  payloadJson: string;
  qrFilePath: string;
  qrRelativePath: string;
  qrDataUrl: string;
}> {
  if (!fs.existsSync(BARCODE_DIR)) {
    fs.mkdirSync(BARCODE_DIR, { recursive: true });
  }

  const payload: BarcodePayloadData = {
    nama: input.nama || "-",
    nik: input.nik || "-",
    judul_dokumen: input.judul_dokumen || "-",
    ...(input.nomor_surat && { nomor_surat: input.nomor_surat }),
    ...(input.tanggal_terbit && { tanggal_terbit: input.tanggal_terbit }),
    ...(input.tte_link && { tte_link: input.tte_link }),
    ...(input.document_id && { document_id: input.document_id }),
  };

  const payloadJson = JSON.stringify(payload);
  // If signer has a verified TTE link, encode structured info with TTE link cleanly
  const qrContent = payload.tte_link
    ? `${payload.tte_link}\n---\nNama: ${payload.nama}\nNIK: ${payload.nik}\nJudul: ${payload.judul_dokumen}\nNo: ${payload.nomor_surat || "-"}`
    : payloadJson;

  const fileName = `qr-${input.document_id || Date.now()}.png`;
  const qrFilePath = path.join(BARCODE_DIR, fileName);
  const qrRelativePath = `barcodes/${fileName}`;

  await QRCode.toFile(qrFilePath, qrContent, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const qrDataUrl = await QRCode.toDataURL(qrContent, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  return {
    payload,
    payloadJson,
    qrFilePath,
    qrRelativePath,
    qrDataUrl,
  };
}
