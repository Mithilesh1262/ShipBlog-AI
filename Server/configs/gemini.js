import { GoogleGenAI } from "@google/genai";

async function main(prompt) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.6-flash";
  const generate = (selectedModel) => ai.models.generateContent({
    model: selectedModel,
    contents: prompt,
  });
  let result;
  try {
    result = await generate(model);
  } catch (error) {
    if (Number(error?.status) !== 503) {
      throw error;
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
    try {
      result = await generate(model);
    } catch (retryError) {
      if (Number(retryError?.status) !== 503 || fallbackModel === model) {
        throw retryError;
      }

      result = await generate(fallbackModel);
    }
  }

  const content = result.text?.trim();
  if (!content) {
    throw new Error("Gemini returned an empty response");
  }

  return content;
}

export default main;