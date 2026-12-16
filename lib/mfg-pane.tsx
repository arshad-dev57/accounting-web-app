'use client';

import React, { createContext, useContext, useLayoutEffect } from 'react';

const MfgPaneReadyContext = createContext<(key: string) => void>(() => {});

export function MfgPaneReadyProvider({
  mark,
  children,
}: {
  mark: (key: string) => void;
  children: React.ReactNode;
}) {
  return <MfgPaneReadyContext.Provider value={mark}>{children}</MfgPaneReadyContext.Provider>;
}

/** Tell the manufacturing shell this screen has something to show, so a tab switch can land on it directly. */
export function useMfgPaneReady(key: string, ready: boolean) {
  const mark = useContext(MfgPaneReadyContext);
  useLayoutEffect(() => {
    if (key && ready) mark(key);
  }, [key, ready, mark]);
}
