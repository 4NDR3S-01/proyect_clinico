/// <reference types="jest" />

// lucide-react-native solo se publica como ESM; en las pruebas cada ícono es un nodo vacío y oculto.
jest.mock('lucide-react-native', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return new Proxy({ __esModule: true }, {
    get: (target: Record<string | symbol, unknown>, key) => key in target ? target[key] : function MockLucideIcon() {
      return React.createElement(View, { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    },
  });
});

jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return function MockMaterialCommunityIcon({ name }: { name: string }) {
    return React.createElement(Text, { accessibilityElementsHidden: true }, name);
  };
});

jest.mock('@expo/vector-icons/MaterialIcons', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return function MockMaterialIcon({ name }: { name: string }) {
    return React.createElement(Text, { accessibilityElementsHidden: true }, name);
  };
});

// Shared Jest setup is intentionally small. Test doubles stay beside the tests that need them.
