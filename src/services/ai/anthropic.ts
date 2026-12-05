import type { ProviderConfig } from './keyVault'
import { mealPrompt, outputSchema } from './prompt'
import type { MealInput } from './types'

export function anthropicRequest(config: ProviderConfig, input: MealInput) {
  const content: object[] = [{ type: 'text', text: input.text || 'Estimate the food in this photo.' }]
  if (input.image)
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: input.image.split(',')[1] },
    })
  return {
    path: '/messages',
    body: {
      model: config.model,
      max_tokens: 4096,
      system: mealPrompt(input.locale,input.correction),
      messages: [{ role: 'user', content }],
      tools: [
        {
          name: 'record_estimate',
          description: 'Return the meal for human review.',
          input_schema: outputSchema,
        },
      ],
      tool_choice: { type: 'tool', name: 'record_estimate' },
    },
  }
}
