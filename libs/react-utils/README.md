# @telperion/react-utils

React hooks and components for fetching, forms and reactive storage.

> Formerly published as `@thalesrc/react-utils`. Replace the dependency and the `@thalesrc/react-utils` imports with `@telperion/react-utils`: the API is the same.

## Installation

```bash
npm install @telperion/react-utils
```

## Modules

- **hooks**: `useConstant`, `usePrevious`, `useObjectMemo`, `useInterval`, `useSubscribe`, `useObservable`, `useUniqueId`, `useDebouncedEffect`, `useExistingPromiseCall`, `useFetch` / `useAutoFetch` and their auth-aware variants with `AuthFetchContext`
- **form**: `Form` (`FormForwarded`) and `Field` components on top of `react-hook-form`
- **storage**: `useLocalStorage` / `useSessionStorage` with their context providers, built on [`@telperion/reactive-storage`](https://www.npmjs.com/package/@telperion/reactive-storage)

Import from the sub-path of the module you need, e.g. `@telperion/react-utils/hooks/previous.hook`.

## Running unit tests

Run `nx test react-utils` to execute the unit tests via [Jest](https://jestjs.io).

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE) © Telperion Technology
