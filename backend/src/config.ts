import 'dotenv/config';
import { z } from 'zod';
const schema = z.object({
  DATABASE_URL: z.string().startsWith('postgresql://'),
  PORT: z.coerce.number().int().min(1024).max(65535).default(8000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_ORIGIN: z.string().url().default('http://127.0.0.1:5173'),
  ENABLE_GITHUB: z.enum(['true', 'false']).default('true'),
  ENABLE_GITLAB: z.enum(['true', 'false']).default('true'),
  CONTAINER_MODE: z.enum(['true', 'false']).default('false'),
  GITLAB_TOKEN: z.string().max(512).default(''),
  URLHAUS_AUTH_KEY: z.string().max(512).default(''),
  OSINT_USER_AGENT: z.string().min(3).max(200).default('AtlasOSINT-local/1.0'),
});
export const env = schema.parse(process.env);
