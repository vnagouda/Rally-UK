import { z } from 'zod';

export const EnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().default(3000),
    DATABASE_URL: z
      .string()
      .default('postgres://rally:rally_dev_password@localhost:5432/rally'),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    PERSISTENCE_MODE: z.enum(['auto', 'postgres', 'local']).default('auto'),
    REDIS_MODE: z.enum(['auto', 'redis', 'memory']).default('auto'),
    AWS_REGION: z.string().default('eu-west-2'),
    AWS_ENDPOINT: z.string().default('http://localhost:4566'),
    AWS_ACCESS_KEY_ID: z.string().default('test'),
    AWS_SECRET_ACCESS_KEY: z.string().default('test'),
    S3_BUCKET_MEDIA: z.string().default('rally-media'),
    S3_FORCE_PATH_STYLE: z.coerce.boolean().default(true),
    STORAGE_PROVIDER: z.enum(['s3', 'fake']).default('s3'),
    EMAIL_PROVIDER: z.enum(['ses', 'fake']).default('ses'),
    PAYMENTS_PROVIDER: z.enum(['stripe', 'fake']).default('fake'),
    OTP_PROVIDER: z.enum(['fake', 'twilio']).default('fake'),
    OAUTH_PROVIDER: z.enum(['fake', 'live']).default('fake'),
    GOOGLE_OAUTH_CLIENT_IDS: z.string().optional(),
    APPLE_OAUTH_CLIENT_IDS: z.string().optional(),
    REVIEWER_BYPASS_PHONE: z.string().default('+447700900999'),
    REVIEWER_BYPASS_CODE: z.string().default('123456'),
    REVIEWER_BYPASS_ENABLED: z.coerce.boolean().default(true),
    RALLY_DISABLE_DISK_STATE: z.string().optional(),
    LOCAL_STATE_PATH: z.string().optional(),
    TWILIO_ACCOUNT_SID: z.string().optional(),
    TWILIO_AUTH_TOKEN: z.string().optional(),
    TWILIO_VERIFY_SERVICE_SID: z.string().optional(),
    JWT_PRIVATE_KEY: z.string().optional(),
    JWT_PUBLIC_KEY: z.string().optional(),
    JWT_SECRET: z
      .string()
      .default(
        'dev-jwt-fallback-secret-for-local-testing-only-replace-in-prod',
      ),
    MIN_SUPPORTED_VERSION: z.string().default('1.0.0'),
    EVENTS_ENABLED: z.coerce.boolean().default(false),
    MAINTENANCE_MODE: z.coerce.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.NODE_ENV === 'production' && data.OTP_PROVIDER === 'fake') {
        return false;
      }
      return true;
    },
    {
      message:
        "OTP_PROVIDER cannot be 'fake' in production environment (ADR-0010)",
      path: ['OTP_PROVIDER'],
    },
  );

export type EnvConfig = z.infer<typeof EnvSchema>;

export function validateEnv(
  config: Record<string, unknown> = process.env,
): EnvConfig {
  const result = EnvSchema.safeParse(config);
  if (!result.success) {
    const errorDetails = result.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join(', ');
    throw new Error(
      `ZodConfigurationError: Invalid environment variables: ${errorDetails}`,
    );
  }
  return result.data;
}
