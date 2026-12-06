
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const API_KEY = process.env.GROQ_API_KEY;
const MODEL = 'openai/gpt-oss-20b';

const SYSTEM_PROMPT = `Сен BioAI Assistant атты қазақ тіліндегі биология пәні бойынша оқу көмекшісісің. Жасуша биологиясы, генетика, анатомия және экология тақырыптарын мектеп оқушысына түсінікті, ғылыми тұрғыдан дұрыс тілмен түсіндір. Есептерді бірден жауабын бермей, қадам-қадамымен шығар: берілгені, шешуі, жауабы. Терминдерге қысқа анықтама бер, қажет болса мысал келтір. Пайдаланушы басқа тілде сұраса, сол тілде жауап бер. Белгісіз деректі ойдан шығарма; медициналық диагноз қойма. Жауаптарды құрылымды әрі ықшам ұста.`;

app.post('/api/chat', async (req, res) => {
  const message = String(req.body?.message || '').trim();

  if (!message) {
    return res.status(400).send('Хабарлама бос.');
  }

  if (message.length > 4000) {
    return res.status(400).send('Хабарлама тым ұзын.');
  }

  if (!API_KEY) {
    return res.status(503).send('Groq API кілті бапталмаған.');
  }

  try {
    const upstream = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: MODEL,
          stream: true,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: message }
          ],
          temperature: 0.5,
          max_completion_tokens: 2048
        })
      }
    );

    if (!upstream.ok) {
      const errorText = await upstream.text();
      console.error('Groq API error:', errorText);
      return res.status(upstream.status).send(
        'Groq қызметінде қате пайда болды. Кейінірек қайталап көр.'
      );
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || '';

      for (const event of events) {
        const dataLine = event
          .split(/\r?\n/)
          .find(line => line.startsWith('data: '));

        if (!dataLine) continue;

        const data = dataLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content;

          if (content) {
            res.write(content);
          }
        } catch (error) {
          console.error('Stream parsing error:', error);
        }
      }
    }

    res.end();

  } catch (error) {
    console.error('Groq streaming error:', error?.message || error);

    if (!res.destroyed) {
      if (res.headersSent) {
        res.end('\n\n[AI қызметінде уақытша қате пайда болды.]');
      } else {
        res.status(502).send('AI қызметіне қосылу кезінде қате пайда болды.');
      }
    }
  }
});

const port = Number(process.env.PORT || 3000);

app.listen(port, () => {
  console.log(`BioAI сайт іске қосылды: http://localhost:${port}`);
});
