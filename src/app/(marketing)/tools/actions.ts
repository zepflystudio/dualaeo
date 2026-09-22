'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { isDisposableEmail, normalizeDomain } from '@/lib/free-check/limits';
import { guardByIp } from '@/lib/guard';
import { TOOLS } from '@/lib/tools/registry';

const schema = z.object({
  tool: z.enum(TOOLS.map((tool) => tool.key) as [string, ...string[]]),
  email: z.email(),
  target: z.string().trim().min(2).max(200),
  // Our own tool path with its query, never an external URL.
  resultPath: z.string().regex(/^\/tools\/[a-z0-9-]+(\?[^\s]*)?$/),
});

/** "Email me this result": captures the lead (source tool:<key>) and sends the link. Works without JavaScript. */
export async function emailToolResultAction(formData: FormData): Promise<void> {
  const parsed = schema.safeParse({
    tool: formData.get('tool'),
    email: formData.get('email'),
    target: formData.get('target'),
    resultPath: formData.get('resultPath'),
  });
  if (!parsed.success) redirect('/tools');
  const { tool: key, email, target, resultPath } = parsed.data;
  const tool = TOOLS.find((entry) => entry.key === key)!;
  const back = `${resultPath}${resultPath.includes('?') ? '&' : '?'}`;

  const throttle = await guardByIp({ bucket: 'tool:email', limit: 10, windowSeconds: 3600 });
  if (!throttle.ok) redirect(`${back}emailed=limit`);
  if (isDisposableEmail(email)) redirect(`${back}emailed=invalid`);

  const domain = /\./.test(target) && !/\s/.test(target) ? normalizeDomain(target) : '';
  await prisma.lead.create({
    data: {
      email: email.toLowerCase(),
      businessName: domain || target,
      domain,
      source: `tool:${tool.key}`,
      utm: { tool: tool.key },
    },
  });
  await sendTemplate({
    to: email,
    template: 'tool-result',
    payload: { toolName: tool.name, target, resultUrl: `${appUrl()}${resultPath}` },
  });
  redirect(`${back}emailed=1`);
}
