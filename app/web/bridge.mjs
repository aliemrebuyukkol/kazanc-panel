// Swift köprüsü: ağ, dosya, Anahtar Zinciri ve Google izni (app/Sources/Bridge.swift).
export const call = (op, args = {}) => window.webkit.messageHandlers.native.postMessage({ op, ...args });
