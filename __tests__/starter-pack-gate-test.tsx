import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { StarterPackGate } from '@/components/server-feature-gate';

const mockState = { serverGated: true, collections: false };

jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/mutation-meta', () => ({}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/api/backend', () => ({ useCapabilities: () => ({ starterPacks: { serverGated: mockState.serverGated } }) }));
jest.mock('@/api/ap/server', () => ({
  useServerFeature: () => mockState.collections,
  useServerFeatures: () => ({ data: { collections: mockState.collections }, isPending: false, error: null, refetch: jest.fn() }),
}));
jest.mock('@/components/settings', () => ({ SettingsScreen: () => null }));
jest.mock('@/components/query-state', () => ({ QueryState: () => null }));

const gate = () =>
  render(
    <StarterPackGate title="title">
      <Text>pack</Text>
    </StarterPackGate>,
  );

describe('StarterPackGate', () => {
  it('opens starter packs where the server does not decide', async () => {
    Object.assign(mockState, { serverGated: false, collections: false });
    expect((await gate()).queryByText('pack')).toBeTruthy();
  });

  it('opens collections only where the server has them', async () => {
    Object.assign(mockState, { serverGated: true, collections: false });
    expect((await gate()).queryByText('pack')).toBeNull();
    Object.assign(mockState, { serverGated: true, collections: true });
    expect((await gate()).queryByText('pack')).toBeTruthy();
  });
});
