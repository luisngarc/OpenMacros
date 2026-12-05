import type { ProviderConfig } from './keyVault'
import { mealPrompt, outputSchema } from './prompt'
import type { MealInput } from './types'

export function openaiRequest(config: ProviderConfig, input: MealInput) {
  const content = input.image
    ? [
        { type: 'text', text: input.text || 'Estimate the food in this photo.' },
        { type: 'image_url', image_url: { url: input.image } },
      ]
    : input.text
  return {
    path: '/chat/completions',
    body: {
      model: config.model,
      messages: [
        { role: 'system', content: mealPrompt(input.locale,input.correction) },
        { role: 'user', content },
      ],
      response_format:
        config.provider === 'openai'
          ? {
              type: 'json_schema',
              json_schema: { name: 'meal_estimate', strict: true, schema: outputSchema },
            }
          : { type: 'json_object' },
    },
  }
}
