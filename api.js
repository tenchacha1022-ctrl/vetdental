const express = require('express');
const cors = require('cors');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
app.use(cors());
app.use(express.json());

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

app.post('/api/ask', async (req, res) => {
  const { question, lectureText, pdfs, lang } = req.body;
  const langInstruction = lang === 'en'
    ? 'Answer in English.'
    : '日本語で答えてください。';
  const system = `あなたは獣医歯科の専門教育AIアシスタントです。樋口翔太先生の講義内容をもとに受講生の質問に答えてください。
${langInstruction}
専門的かつ分かりやすく200字程度で答えてください。

【参照資料】
配布PDF：${pdfs && pdfs.length > 0 ? pdfs.join('、') : 'なし'}

【講義テキスト】
${lectureText || '（未登録）'}`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system,
      messages: [{ role: 'user', content: question }]
    });
    res.json({ answer: message.content[0].text });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/', (req, res) => res.send('VetDental API running'));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
