declare module '*.ink' {
  /** ink 대본을 변환한 JSON 글자(inkjs 의 Story 에 그대로 넣는다) */
  const json: string;
  export default json;
}

/** package.json 의 버전(vite.config.ts 의 define) */
declare const __APP_VERSION__: string;
