const express = require('express');
const cors = require('cors');
const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// AI回答生成
app.post('/api/ask', async (req, res) => {
  const { question, student, lang } = req.body;

  // Supabaseから最新の講義テキストとPDFを取得
  const { data: ctx } = await supabase
    .from('lecture_context')
    .select('*')
    .single();

  const lectureText = ctx?.lecture_text || '';
  const pdfs = ctx?.pdfs || [];

  const langInstruction = lang === 'en' ? 'Answer in English.' : '日本語で答えてください。';
  const system = `あなたは獣医歯科の専門教育AIアシスタントです。樋口翔太先生の講義内容をもとに受講生の質問に答えてください。
${langInstruction}
専門的かつ分かりやすく200字程度で答えてください。

【参照資料】
配布PDF：${pdfs.length > 0 ? pdfs.join('、') : 'なし'}

【講義テキスト】
${lectureText || '（未登録）'}`;

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system,
      messages: [{ role: 'user', content: question }]
    });
    const aiAnswer = message.content[0].text;

    // Supabaseに質問と回答を保存
    const { data, error } = await supabase
      .from('questions')
      .insert({
        student: student || '匿名',
        question,
        lang: lang || 'ja',
        ai_answer: aiAnswer,
        status: 'ai_answered'
      })
      .select()
      .single();

    res.json({ answer: aiAnswer, id: data?.id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 質問一覧取得
app.get('/api/questions', async (req, res) => {
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .order('created_at', { ascending: false });
  res.json(data || []);
});

// 質問を承認・修正
app.patch('/api/questions/:id', async (req, res) => {
  const { id } = req.params;
  const { status, final_answer } = req.body;
  const { data, error } = await supabase
    .from('questions')
    .update({ status, final_answer })
    .eq('id', id)
    .select()
    .single();
  res.json(data);
});

// 講義テキスト取得
app.get('/api/context', async (req, res) => {
  const { data } = await supabase
    .from('lecture_context')
    .select('*')
    .single();
  res.json(data || { lecture_text: '', pdfs: [] });
});

// 講義テキスト更新
app.post('/api/context', async (req, res) => {
  const { lecture_text, pdfs } = req.body;
  const { data } = await supabase
    .from('lecture_context')
    .update({ lecture_text, pdfs, updated_at: new Date().toISOString() })
    .neq('id', '00000000-0000-0000-0000-000000000000')
    .select()
    .single();
  res.json(data);
});

app.get('/', (req, res) => res.send('VetDental API running'));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
