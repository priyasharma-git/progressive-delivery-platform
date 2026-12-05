import { request } from './client';
import type { Application } from '../types';

export const applicationsApi = {
  list: () => request<Application[]>('/applications'),
  register: (body: Omit<Application, 'id' | 'createdAt'>) =>
    request<Application>('/applications', { method: 'POST', body: JSON.stringify(body) }),
};
