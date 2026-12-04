import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { StarterPackGate } from '@/components/server-feature-gate';

const mockState = { protocol: 'ap', collections: false };

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/api/backend', () => ({ useCapabilities: () => ({ protocol: mockState.protocol }) }));
jest.mock('@/api/ap/server', () => ({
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
  it('opens starter packs on Bluesky', async () => {
    Object.assign(mockState, { protocol: 'bsky', collections: false });
    expect((await gate()).queryByText('pack')).toBeTruthy();
  });

  it('opens collections only where the server has them', async () => {
    Object.assign(mockState, { protocol: 'ap', collections: false });
    expect((await gate()).queryByText('pack')).toBeNull();
    Object.assign(mockState, { protocol: 'ap', collections: true });
    expect((await gate()).queryByText('pack')).toBeTruthy();
  });
});
