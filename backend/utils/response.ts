import { ENV } from "../constants";

const KEY_OBJECT_LIST: string[] = [];
const KEY_ARRAY_KEY: string[] = ["histories", "attachments", "versions"];

const KEY_FILEPATH_LIST: string[] = [
  "photo",
  "filepath",
  "pdf_filepath",
  "filepath_attachment",
  "tte_link",
];
const KEY_PATH_STRINGIFY_LIST: string[] = ["employee"];
const KEY_DELETE_LIST: string[] = ["password", "is_deleted"];

const GetSignedUrl = (key: string) => {
  if (!key) return key;
  if (key.startsWith("http://") || key.startsWith("https://")) {
    return key;
  }
  const appUrl = process.env.APP_URL || ENV.APP_URL || "http://localhost:4005";
  const cleanKey = key.replace(/^\/?(repository\/)?/, "");
  return `${appUrl}/repository/${cleanKey}`;
};

const HandleResponseData = (params: { [key: string]: any }) => {
  if (!params) return params;

  const data = { ...params };

  for (const key of Object.keys(params)) {
    if (KEY_OBJECT_LIST.includes(key) && params[key]) {
      if (typeof params[key] == "string") continue;
      if (params[key] == undefined) continue;
      if (params[key] == null) continue;

      data[key] = HandleResponseData(params[key]);
    }

    if (KEY_ARRAY_KEY.includes(key) && params[key]) {
      data[key] = params[key].map((item: any) => HandleResponseData(item));
    }

    if (KEY_FILEPATH_LIST.includes(key) && params[key]) {
      data[key] = GetSignedUrl(params[key]);
    }

    if (KEY_PATH_STRINGIFY_LIST.includes(key) && params[key]) {
      // data[key] = JSON.parse(params[key]);
      if (typeof params[key] == "string") {
        data[key] = JSON.parse(params[key]);
      }
    }

    if (KEY_DELETE_LIST.includes(key)) {
      delete data[key];
    }
  }

  return data;
};

export const ResponseData = (params: object[] | object) => {
  if (Array.isArray(params)) {
    if (typeof params[0] === "string") return params;

    return params.map((item: any) => HandleResponseData(item));
  }

  return HandleResponseData(params);
};
