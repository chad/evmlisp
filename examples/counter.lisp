; Counter contract in EVMLisp
; A simple contract that stores and manipulates a counter value

(contract Counter
  ; get() -> uint256
  ; Returns the current counter value
  (external "get()"
    []
    (let [value (sload 0)]
      (mstore 0 value)
      (return 0 32)))

  ; increment()
  ; Increases counter by 1
  (external "increment()"
    []
    (let [current (sload 0)
          new-val (+ current 1)]
      (sstore 0 new-val)
      (stop)))

  ; decrement()
  ; Decreases counter by 1
  (external "decrement()"
    []
    (let [current (sload 0)]
      (require (> current 0))
      (sstore 0 (- current 1))
      (stop)))

  ; set(uint256)
  ; Sets counter to a specific value
  (external "set(uint256)"
    [value]
    (sstore 0 value)
    (stop)))
