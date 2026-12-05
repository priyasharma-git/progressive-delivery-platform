import { applicationsApi } from './api/applications';
import { rolloutsApi } from './api/rollouts';

export * from './types';

export const api = {
  applications: applicationsApi.list,
  registerApplication: applicationsApi.register,
  getRollout: rolloutsApi.get,
  getRolloutHistory: rolloutsApi.history,
  getRolloutConfiguration: rolloutsApi.configuration,
  createRollout: rolloutsApi.create,
  updateRollout: rolloutsApi.update,
  action: rolloutsApi.action,
};
