// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { jsx as make, jsxs as makeAll, Fragment } from "react/jsx-runtime";
// .scoot files say `class`, as HTML does. React says `className`.
const plain = (type: any, props: any): any => {
  if (type?.scoot === true || props === null || !("class" in props)) return props;
  const { class: name, className, ...rest } = props;
  return { ...rest, className: className === undefined ? name : `${className} ${name}` };
};
export const jsx = (type: any, props: any, key?: any): any => make(type, plain(type, props), key);
export const jsxs = (type: any, props: any, key?: any): any => makeAll(type, plain(type, props), key);
export { Fragment };
