import { Role } from '@prisma/client';
import { Request } from 'express';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: Role;
}

export interface AuthedRequest extends Request {
  user: AuthUser;
}
