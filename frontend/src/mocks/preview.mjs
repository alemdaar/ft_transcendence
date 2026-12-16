import { startGroupPreview } from "./groups/preview.mjs";

process.env.VITE_STUDY_MOCK = "true";
process.env.VITE_STUDY_TEST_TOKEN = "false";
process.env.VITE_AUTH_MOCK = "true";

await startGroupPreview();
console.log("Frontend mock preview: http://localhost:5192");
console.log("Mock data only. No backend service is required.");
