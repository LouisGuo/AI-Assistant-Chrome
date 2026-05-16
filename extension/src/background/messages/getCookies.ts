import type { PlasmoMessaging } from "@plasmohq/messaging"

export type RequestBody = void

export type ResponseBody = {
  success: boolean
  cookies: Array<{ name: string; value: string; domain: string; path: string }>
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  const url = req.sender?.tab?.url
  if (!url) {
    res.send({ success: false, cookies: [], error: "No URL" })
    return
  }
  try {
    const cookies = await chrome.cookies.getAll({ url })
    res.send({
      success: true,
      cookies: cookies.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
      })),
    })
  } catch (e: any) {
    res.send({ success: false, cookies: [], error: e.message })
  }
}

export default handler
