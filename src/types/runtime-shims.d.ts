// 运行时预览依赖的类型声明（browser 端包无自带类型）
declare module '@babel/standalone' {
  export function transform(code: string, opts?: Record<string, unknown>): { code: string };
  const Babel: { transform: typeof transform };
  export default Babel;
}

declare module 'react-native-web' {
  export const View: any;
  export const Text: any;
  export const Image: any;
  export const ScrollView: any;
  export const Pressable: any;
  export const ImageBackground: any;
  export const StyleSheet: any;
  export const Alert: any;
  export const StatusBar: any;
  export const Dimensions: any;
  export function useWindowDimensions(): { width: number; height: number; scale: number; fontScale: number };
}
