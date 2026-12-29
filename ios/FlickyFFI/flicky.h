// The C interface of core/ffi/src/lib.rs, which describes each call.
#include <stddef.h>
#include <stdint.h>

int32_t flicky_open(const uint8_t *dictionary, size_t size, const uint8_t *keys, size_t keys_length);
int32_t flicky_attach(uint32_t number, uint32_t table, const uint8_t *data, size_t size);
void flicky_close(uint32_t number);
int32_t flicky_ask(uint32_t number, uint32_t question, const uint8_t *text, size_t length);
const uint8_t *flicky_answer(void);
