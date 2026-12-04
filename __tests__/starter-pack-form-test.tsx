import { act, render } from '@testing-library/react-native';

import { StarterPackForm } from '@/components/starter-pack-form';

const mockButton = { press: () => {} };
const mockFields: ((text: string) => void)[] = [];

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/api/backend', () => ({
  useCapabilities: () => ({
    graphemeLimit: false,
    starterPacks: { strings: 'collections', limits: { name: 40, description: 100 }, topic: true },
  }),
}));
jest.mock('@/api/compose-defaults', () => ({ deviceLanguage: () => 'fr' }));
jest.mock('@/components/compose-extras', () => ({ LanguagePicker: () => null }));
jest.mock('@/components/length-counter', () => ({ LengthCounter: () => null }));
jest.mock('@/components/settings', () => ({ Section: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/text-field', () => ({
  TextField: ({ onChangeText }: { onChangeText: (text: string) => void }) => {
    mockFields.push(onChangeText);
    return null;
  },
}));
jest.mock('@/components/button', () => ({
  Button: ({ onPress }: { onPress: () => void }) => {
    mockButton.press = onPress;
    return null;
  },
}));

describe('StarterPackForm', () => {
  beforeEach(() => {
    mockFields.length = 0;
  });

  it('keeps a collection without a language without one when saved', async () => {
    const onSubmit = jest.fn();
    await render(<StarterPackForm initial={{ name: 'Rust' }} submitLabel="save" loading={false} onSubmit={onSubmit} />);
    await act(async () => mockFields[0]('Rust folks'));
    mockButton.press();
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Rust folks', description: undefined, tag: undefined, language: undefined });
  });

  it('starts a new collection in the device language', async () => {
    const onSubmit = jest.fn();
    await render(<StarterPackForm submitLabel="create" loading={false} onSubmit={onSubmit} />);
    await act(async () => mockFields[0]('Rust'));
    mockButton.press();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rust', language: 'fr' }));
  });
});
