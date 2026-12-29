// Passes calls from ArkTS to the Rust engine in core/ffi. Text crosses as UTF-8.
#include <napi/native_api.h>

#include <cstddef>
#include <cstdint>
#include <string>

extern "C" {
int32_t flicky_open(const uint8_t *dictionary, size_t size, const uint8_t *keys, size_t keys_length);
int32_t flicky_attach(uint32_t number, uint32_t table, const uint8_t *data, size_t size);
void flicky_close(uint32_t number);
int32_t flicky_ask(uint32_t number, uint32_t question, const uint8_t *text, size_t length);
const uint8_t *flicky_answer();
}

namespace {

napi_value Fail(napi_env env, const char *message) {
    napi_throw_error(env, nullptr, message);
    return nullptr;
}

template <size_t N> bool ReadArguments(napi_env env, napi_callback_info info, napi_value (&values)[N]) {
    size_t count = N;
    return napi_get_cb_info(env, info, &count, values, nullptr, nullptr) == napi_ok && count == N;
}

bool ReadText(napi_env env, napi_value value, std::string &text) {
    size_t length = 0;
    if (napi_get_value_string_utf8(env, value, nullptr, 0, &length) != napi_ok) {
        return false;
    }
    text.resize(length + 1);
    if (napi_get_value_string_utf8(env, value, text.data(), text.size(), &length) != napi_ok) {
        return false;
    }
    text.resize(length);
    return true;
}

const uint8_t *Bytes(const std::string &text) { return reinterpret_cast<const uint8_t *>(text.data()); }

// open(dictionary: ArrayBuffer, keys: string): number
napi_value Open(napi_env env, napi_callback_info info) {
    napi_value values[2];
    void *data = nullptr;
    size_t size = 0;
    std::string keys;
    if (!ReadArguments(env, info, values) || napi_get_arraybuffer_info(env, values[0], &data, &size) != napi_ok ||
        !ReadText(env, values[1], keys)) {
        return Fail(env, "open needs a dictionary and keys");
    }
    const int32_t number = flicky_open(static_cast<const uint8_t *>(data), size, Bytes(keys), keys.size());
    if (number < 0) {
        return Fail(env, "the dictionary is not usable");
    }
    napi_value result = nullptr;
    napi_create_int32(env, number, &result);
    return result;
}

// attach(number: number, table: number, file: ArrayBuffer): void
napi_value Attach(napi_env env, napi_callback_info info) {
    napi_value values[3];
    uint32_t number = 0;
    uint32_t table = 0;
    void *data = nullptr;
    size_t size = 0;
    if (!ReadArguments(env, info, values) || napi_get_value_uint32(env, values[0], &number) != napi_ok ||
        napi_get_value_uint32(env, values[1], &table) != napi_ok ||
        napi_get_arraybuffer_info(env, values[2], &data, &size) != napi_ok) {
        return Fail(env, "attach needs an engine number, a table and a file");
    }
    if (flicky_attach(number, table, static_cast<const uint8_t *>(data), size) < 0) {
        return Fail(env, "the table is not usable");
    }
    return nullptr;
}

// close(number: number): void
napi_value Close(napi_env env, napi_callback_info info) {
    napi_value values[1];
    uint32_t number = 0;
    if (!ReadArguments(env, info, values) || napi_get_value_uint32(env, values[0], &number) != napi_ok) {
        return Fail(env, "close needs an engine number");
    }
    flicky_close(number);
    return nullptr;
}

// ask(number: number, question: number, text: string): string
napi_value Ask(napi_env env, napi_callback_info info) {
    napi_value values[3];
    uint32_t number = 0;
    uint32_t question = 0;
    std::string text;
    if (!ReadArguments(env, info, values) || napi_get_value_uint32(env, values[0], &number) != napi_ok ||
        napi_get_value_uint32(env, values[1], &question) != napi_ok || !ReadText(env, values[2], text)) {
        return Fail(env, "ask needs an engine number, a question and text");
    }
    const int32_t length = flicky_ask(number, question, Bytes(text), text.size());
    if (length < 0) {
        return Fail(env, "the engine could not answer");
    }
    napi_value result = nullptr;
    napi_create_string_utf8(env, reinterpret_cast<const char *>(flicky_answer()), static_cast<size_t>(length), &result);
    return result;
}

napi_value Init(napi_env env, napi_value exports) {
    const napi_property_descriptor functions[] = {
        {"open", nullptr, Open, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"attach", nullptr, Attach, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"close", nullptr, Close, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ask", nullptr, Ask, nullptr, nullptr, nullptr, napi_default, nullptr},
    };
    napi_define_properties(env, exports, sizeof(functions) / sizeof(functions[0]), functions);
    return exports;
}

napi_module flickyModule = {1, 0, nullptr, Init, "flicky", nullptr, {nullptr}};

} // namespace

extern "C" __attribute__((constructor)) void RegisterFlickyModule() { napi_module_register(&flickyModule); }
