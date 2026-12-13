import { circleNoteCompletion, circleNoteTurnHttp } from '@/lib/ai/circle-note-turn'
import { openAiSession } from '@/lib/ai/guard'
import { authenticateAiUser, experienceWouldCallProvider } from '@/lib/ai/policy'
import { requestCircleNoteSuggestion } from '@/lib/providers/circle-note-suggestion'
import { configuredTextModel } from '@/lib/providers/title-suggestions'
import { loadCircleNoteContext } from '@/lib/questions/circle-note-context'
import { experienceRouteWriteTarget } from '@/lib/questions/experience-production'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const session = await openAiSession()
  if (session instanceof Response) return session
  const model = configuredTextModel({
    OPENAI_TEXT_MODEL: process.env.OPENAI_TEXT_MODEL,
    OPENAI_MODEL: process.env.OPENAI_MODEL,
  })
  return circleNoteTurnHttp(request, {
    session,
    authenticate: authenticateAiUser,
  }, {
    writeTarget: () => experienceRouteWriteTarget(),
    loadContext: loadCircleNoteContext,
    wouldCall: () => experienceWouldCallProvider(model),
    complete: async ({ circle, context }) => requestCircleNoteSuggestion({
      apiKey: process.env.OPENAI_API_KEY?.trim() ?? '',
      model,
      messages: circleNoteCompletion({ circle, context }),
    }),
  })
}
