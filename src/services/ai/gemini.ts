import type { ProviderConfig } from './keyVault'
import { mealPrompt, outputSchema } from './prompt'
import type { MealInput } from './types'

export function geminiRequest(config: ProviderConfig, input: MealInput) {
  const parts: object[] = [{ text: input.text || 'Estimate the food in this photo.' }]
  if (input.image) parts.push({ inlineData: { mimeType: 'image/jpeg', data: input.image.split(',')[1] } })
  return {
    path: `/models/${encodeURIComponent(config.model)}:generateContent`,
    body: {
      systemInstruction: { parts: [{ text: mealPrompt(input.locale,input.correction) }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: outputSchema },
    },
  }
}
