// Minimal hand-written typings for React 19 (no @types/react available offline).
// Covers only the API surface used by this project.
declare module 'react' {
  export type ReactNode = ReactElement | string | number | boolean | null | undefined | Iterable<ReactNode>;
  export interface ReactElement {
    type: unknown;
    props: unknown;
    key: string | null;
  }
  export type Key = string | number | bigint;
  export type SetStateAction<S> = S | ((prev: S) => S);
  export type Dispatch<A> = (value: A) => void;
  export interface MutableRefObject<T> {
    current: T;
  }
  export interface RefObject<T> {
    current: T;
  }
  export type FC<P = Record<string, unknown>> = (props: P) => ReactNode;
  export type CSSProperties = Record<string, string | number | undefined>;
  export type EffectCallback = () => void | (() => void);
  export type DependencyList = readonly unknown[];

  export function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useEffect(effect: EffectCallback, deps?: DependencyList): void;
  export function useLayoutEffect(effect: EffectCallback, deps?: DependencyList): void;
  export function useRef<T>(initial: T): MutableRefObject<T>;
  export function useMemo<T>(factory: () => T, deps: DependencyList): T;
  export function useCallback<T extends (...args: never[]) => unknown>(fn: T, deps: DependencyList): T;
  export function useReducer<S, A>(reducer: (s: S, a: A) => S, initial: S): [S, Dispatch<A>];
  export function useSyncExternalStore<T>(
    subscribe: (onChange: () => void) => () => void,
    getSnapshot: () => T,
    getServerSnapshot?: () => T,
  ): T;
  export function memo<P>(c: FC<P>): FC<P>;
  export const Fragment: unique symbol;
  export const StrictMode: FC<{ children?: ReactNode }>;
  export function createElement(type: unknown, props?: unknown, ...children: unknown[]): ReactElement;

  export namespace JSX {
    type Element = ReactElement;
    interface ElementAttributesProperty {
      props: object;
    }
    interface ElementChildrenAttribute {
      children: object;
    }
    interface IntrinsicAttributes {
      key?: Key | null;
    }
    interface IntrinsicElements {
      // DOM props are intentionally untyped in this shim.
      [elemName: string]: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    }
  }
}

declare module 'react/jsx-runtime' {
  import * as React from 'react';
  export import JSX = React.JSX;
  export function jsx(type: unknown, props: unknown, key?: unknown): React.ReactElement;
  export function jsxs(type: unknown, props: unknown, key?: unknown): React.ReactElement;
  export const Fragment: typeof React.Fragment;
}

declare module 'react-dom/client' {
  import type { ReactNode } from 'react';
  export interface Root {
    render(node: ReactNode): void;
    unmount(): void;
  }
  export function createRoot(container: Element | DocumentFragment): Root;
}
