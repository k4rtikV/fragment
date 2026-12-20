import { z } from 'zod';
import { buildAuthSchemas } from '../../../../shared/inputPolicy.js';

export const { signupSchema, loginSchema } = buildAuthSchemas(z);
