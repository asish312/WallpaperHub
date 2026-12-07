/**
 * Provider-neutral image understanding.
 * Provider/model/API keys are resolved at runtime from SystemConfig and
 * Script Properties. No provider credential belongs in the workbook.
 */
class AIProviderFactory {
  static supportedProviders() {
    return ["GEMINI", "OPENAI", "ANTHROPIC"];
  }

  static analyzeImage(fileBlob, prompt, config) {
    const provider = String(config.AI_PROVIDER || "").toUpperCase();
    const model = String(config.AI_MODEL || "").trim();
    if (!model) throw new Error("AI_MODEL is required when image analysis is enabled.");

    switch (provider) {
      case "GEMINI": return this.callGemini(fileBlob, prompt, model);
      case "OPENAI": return this.callOpenAI(fileBlob, prompt, model);
      case "ANTHROPIC": return this.callAnthropic(fileBlob, prompt, model);
      default: throw new Error("Unsupported AI_PROVIDER: " + provider);
    }
  }

  static getApiKey(provider) {
    const keyName = "WALLPAPERHUB_" + provider + "_API_KEY";
    const value = PropertiesService.getScriptProperties().getProperty(keyName);
    if (!value) throw new Error("Missing Script Property: " + keyName);
    return value;
  }

  static postJson(url, headers, payload) {
    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: headers || {},
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = response.getResponseCode();
    const body = response.getContentText();
    if (code < 200 || code >= 300) {
      throw new Error("AI provider request failed (" + code + "): " + body.slice(0, 800));
    }
    return JSON.parse(body);
  }

  static callGemini(blob, prompt, model) {
    const key = this.getApiKey("GEMINI");
    const mimeType = blob.getContentType() || "image/jpeg";
    const base64 = Utilities.base64Encode(blob.getBytes());
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
    const result = this.postJson(url, {}, {
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
    });
    const parts = result.candidates && result.candidates[0] &&
      result.candidates[0].content && result.candidates[0].content.parts || [];
    return this.extractJsonText(parts.map(p => p.text || "").join("\n"));
  }

  static callOpenAI(blob, prompt, model) {
    const key = this.getApiKey("OPENAI");
    const mimeType = blob.getContentType() || "image/jpeg";
    const dataUrl = "data:" + mimeType + ";base64," + Utilities.base64Encode(blob.getBytes());
    const result = this.postJson("https://api.openai.com/v1/responses", {
      Authorization: "Bearer " + key
    }, {
      model: model,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: prompt },
          { type: "input_image", image_url: dataUrl, detail: "low" }
        ]
      }],
      text: { format: { type: "json_object" } }
    });
    if (result.output_text) return this.extractJsonText(result.output_text);
    const textParts = [];
    (result.output || []).forEach(item => (item.content || []).forEach(part => {
      if (part.type === "output_text" || part.type === "text") textParts.push(part.text || "");
    }));
    return this.extractJsonText(textParts.join("\n"));
  }

  static callAnthropic(blob, prompt, model) {
    const key = this.getApiKey("ANTHROPIC");
    const mimeType = blob.getContentType() || "image/jpeg";
    const result = this.postJson("https://api.anthropic.com/v1/messages", {
      "x-api-key": key,
      "anthropic-version": "2023-06-01"
    }, {
      model: model,
      max_tokens: 1200,
      system: "You are a careful image cataloguing assistant. Return valid JSON only.",
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mimeType, data: Utilities.base64Encode(blob.getBytes()) } },
          { type: "text", text: prompt }
        ]
      }]
    });
    const text = (result.content || []).filter(x => x.type === "text").map(x => x.text || "").join("\n");
    return this.extractJsonText(text);
  }

  static extractJsonText(text) {
    let raw = String(text || "").trim();
    raw = raw.replace(/^\uFEFF/, "").replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first < 0 || last <= first) throw new Error("AI provider returned no JSON object.");
    return JSON.parse(raw.slice(first, last + 1));
  }
}
