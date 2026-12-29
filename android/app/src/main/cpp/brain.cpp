// Runs the shared script in QuickJS and connects it to the Rust engine and to Brain.kt. Text crosses as UTF-8.
#include <jni.h>

#include <cstdint>
#include <map>
#include <string>

extern "C" {
#include "flicky.h"
}
#include "quickjs.h"

namespace {

constexpr size_t STACK_BYTES = 1024 * 1024;

struct Brain {
    /// The thread that made the call which runs now; all calls come from the main thread.
    JNIEnv *env = nullptr;
    jobject kotlin = nullptr;
    jmethodID received = nullptr;
    jmethodID read = nullptr;
    JSRuntime *runtime = nullptr;
    JSContext *context = nullptr;
    JSValue script = JS_UNDEFINED;
    /// The mapped files that the script reads in place.
    std::map<std::string, jobject> files;
};

Brain *BrainOf(JSContext *context) { return static_cast<Brain *>(JS_GetContextOpaque(context)); }

const uint8_t *Bytes(const std::string &text) { return reinterpret_cast<const uint8_t *>(text.data()); }

bool ReadText(JSContext *context, JSValueConst value, std::string &text) {
    size_t length = 0;
    const char *read = JS_ToCStringLen(context, &length, value);
    if (read == nullptr) {
        return false;
    }
    text.assign(read, length);
    JS_FreeCString(context, read);
    return true;
}

bool ReadNumber(JSContext *context, JSValueConst value, uint32_t &number) { return JS_ToUint32(context, &number, value) == 0; }

jbyteArray ToJava(JNIEnv *env, const std::string &text) {
    const auto length = static_cast<jsize>(text.size());
    jbyteArray bytes = env->NewByteArray(length);
    if (bytes != nullptr) {
        env->SetByteArrayRegion(bytes, 0, length, reinterpret_cast<const jbyte *>(text.data()));
    }
    return bytes;
}

std::string FromJava(JNIEnv *env, jbyteArray bytes) {
    std::string text(static_cast<size_t>(env->GetArrayLength(bytes)), '\0');
    env->GetByteArrayRegion(bytes, 0, static_cast<jsize>(text.size()), reinterpret_cast<jbyte *>(text.data()));
    return text;
}

// open(dictionary: ArrayBuffer, keys: string): number
JSValue Open(JSContext *context, JSValueConst, int, JSValueConst *values) {
    size_t size = 0;
    const uint8_t *data = JS_GetArrayBuffer(context, &size, values[0]);
    std::string keys;
    if (data == nullptr || !ReadText(context, values[1], keys)) {
        return JS_EXCEPTION;
    }
    const int32_t number = flicky_open(data, size, Bytes(keys), keys.size());
    return number < 0 ? JS_ThrowInternalError(context, "the dictionary is not usable") : JS_NewInt32(context, number);
}

// attach(number: number, table: number, file: ArrayBuffer): void
JSValue Attach(JSContext *context, JSValueConst, int, JSValueConst *values) {
    uint32_t number = 0;
    uint32_t table = 0;
    size_t size = 0;
    const uint8_t *data = JS_GetArrayBuffer(context, &size, values[2]);
    if (data == nullptr || !ReadNumber(context, values[0], number) || !ReadNumber(context, values[1], table)) {
        return JS_EXCEPTION;
    }
    return flicky_attach(number, table, data, size) < 0 ? JS_ThrowInternalError(context, "the table is not usable") : JS_UNDEFINED;
}

// close(number: number): void
JSValue Close(JSContext *context, JSValueConst, int, JSValueConst *values) {
    uint32_t number = 0;
    if (!ReadNumber(context, values[0], number)) {
        return JS_EXCEPTION;
    }
    flicky_close(number);
    return JS_UNDEFINED;
}

// ask(number: number, question: number, text: string): string
JSValue Ask(JSContext *context, JSValueConst, int, JSValueConst *values) {
    uint32_t number = 0;
    uint32_t question = 0;
    std::string text;
    if (!ReadNumber(context, values[0], number) || !ReadNumber(context, values[1], question) || !ReadText(context, values[2], text)) {
        return JS_EXCEPTION;
    }
    const int32_t length = flicky_ask(number, question, Bytes(text), text.size());
    if (length < 0) {
        return JS_ThrowInternalError(context, "the engine could not answer");
    }
    return JS_NewStringLen(context, reinterpret_cast<const char *>(flicky_answer()), static_cast<size_t>(length));
}

// read(name: string): ArrayBuffer
JSValue Read(JSContext *context, JSValueConst, int, JSValueConst *values) {
    Brain *brain = BrainOf(context);
    JNIEnv *env = brain->env;
    std::string name;
    if (!ReadText(context, values[0], name)) {
        return JS_EXCEPTION;
    }
    if (brain->files.count(name) == 0) {
        jbyteArray wanted = ToJava(env, name);
        jobject file = env->CallObjectMethod(brain->kotlin, brain->read, wanted);
        env->DeleteLocalRef(wanted);
        if (env->ExceptionCheck() != JNI_FALSE) {
            return JS_ThrowInternalError(context, "%s is not readable", name.c_str());
        }
        brain->files[name] = env->NewGlobalRef(file);
        env->DeleteLocalRef(file);
    }
    jobject kept = brain->files[name];
    auto *data = static_cast<uint8_t *>(env->GetDirectBufferAddress(kept));
    const auto size = static_cast<size_t>(env->GetDirectBufferCapacity(kept));
    return JS_NewArrayBuffer(context, data, size, 0, nullptr, nullptr, false);
}

// send(name: string, ...values: (string | number)[]): string | undefined
JSValue Send(JSContext *context, JSValueConst, int count, JSValueConst *values) {
    Brain *brain = BrainOf(context);
    JNIEnv *env = brain->env;
    if (env->PushLocalFrame(count + 4) != JNI_OK) {
        return JS_ThrowOutOfMemory(context);
    }
    jobjectArray sent = env->NewObjectArray(count, env->FindClass("[B"), nullptr);
    std::string text;
    for (int i = 0; i < count; i++) {
        if (!ReadText(context, values[i], text)) {
            env->PopLocalFrame(nullptr);
            return JS_EXCEPTION;
        }
        jbyteArray bytes = ToJava(env, text);
        env->SetObjectArrayElement(sent, i, bytes);
        env->DeleteLocalRef(bytes);
    }
    auto answer = static_cast<jbyteArray>(env->CallObjectMethod(brain->kotlin, brain->received, sent));
    const bool hasFailed = env->ExceptionCheck() != JNI_FALSE;
    JSValue result = JS_UNDEFINED;
    if (!hasFailed && answer != nullptr) {
        const std::string answered = FromJava(env, answer);
        result = JS_NewStringLen(context, answered.data(), answered.size());
    }
    env->PopLocalFrame(nullptr);
    return hasFailed ? JS_ThrowInternalError(context, "the app failed") : result;
}

/// Throws what stopped the script in Kotlin; a failure of Kotlin itself is on its way already.
void Fail(Brain *brain) {
    JSValue error = JS_GetException(brain->context);
    if (brain->env->ExceptionCheck() == JNI_FALSE) {
        std::string message;
        std::string stack;
        JSValue trace = JS_GetPropertyStr(brain->context, error, "stack");
        ReadText(brain->context, error, message);
        ReadText(brain->context, trace, stack);
        JS_FreeValue(brain->context, trace);
        brain->env->ThrowNew(brain->env->FindClass("app/flicky/keyboard/ScriptError"), (message + "\n" + stack).c_str());
    }
    JS_FreeValue(brain->context, error);
}

/// Calls a function of the script; the caller frees the result, which is an exception after a failure.
JSValue Call(Brain *brain, const char *name, int count, JSValue *values) {
    JSValue function = JS_GetPropertyStr(brain->context, brain->script, name);
    JSValue result = JS_Call(brain->context, function, brain->script, count, values);
    JS_FreeValue(brain->context, function);
    for (int i = 0; i < count; i++) {
        JS_FreeValue(brain->context, values[i]);
    }
    if (JS_IsException(result)) {
        Fail(brain);
    }
    return result;
}

JSValue NewText(Brain *brain, jbyteArray bytes) {
    const std::string text = FromJava(brain->env, bytes);
    return JS_NewStringLen(brain->context, text.data(), text.size());
}

void Destroy(Brain *brain) {
    JS_FreeValue(brain->context, brain->script);
    JS_FreeContext(brain->context);
    JS_FreeRuntime(brain->runtime);
    for (const auto &file : brain->files) {
        brain->env->DeleteGlobalRef(file.second);
    }
    brain->env->DeleteGlobalRef(brain->kotlin);
    delete brain;
}

void AddFunctions(JSContext *context, JSValueConst global) {
    JSValue app = JS_NewObject(context);
    JS_SetPropertyStr(context, app, "open", JS_NewCFunction(context, Open, "open", 2));
    JS_SetPropertyStr(context, app, "attach", JS_NewCFunction(context, Attach, "attach", 3));
    JS_SetPropertyStr(context, app, "close", JS_NewCFunction(context, Close, "close", 1));
    JS_SetPropertyStr(context, app, "ask", JS_NewCFunction(context, Ask, "ask", 3));
    JS_SetPropertyStr(context, app, "read", JS_NewCFunction(context, Read, "read", 1));
    JS_SetPropertyStr(context, app, "send", JS_NewCFunction(context, Send, "send", 1));
    JS_SetPropertyStr(context, global, "app", app);
}

} // namespace

extern "C" JNIEXPORT jlong JNICALL Java_app_flicky_keyboard_Brain_create(JNIEnv *env, jobject self, jbyteArray script,
                                                                         jbyteArray settings, jbyteArray learned, jbyteArray locale) {
    auto *brain = new Brain{};
    brain->env = env;
    brain->kotlin = env->NewGlobalRef(self);
    jclass type = env->GetObjectClass(self);
    brain->received = env->GetMethodID(type, "received", "([[B)[B");
    brain->read = env->GetMethodID(type, "read", "([B)Ljava/nio/ByteBuffer;");
    brain->runtime = JS_NewRuntime();
    JS_SetMaxStackSize(brain->runtime, STACK_BYTES);
    brain->context = JS_NewContext(brain->runtime);
    JS_SetContextOpaque(brain->context, brain);
    JSValue global = JS_GetGlobalObject(brain->context);
    AddFunctions(brain->context, global);
    const std::string code = FromJava(env, script);
    JSValue loaded = JS_Eval(brain->context, code.c_str(), code.size(), "flicky.js", JS_EVAL_TYPE_GLOBAL);
    bool hasFailed = JS_IsException(loaded);
    if (hasFailed) {
        Fail(brain);
    } else {
        brain->script = JS_GetPropertyStr(brain->context, global, "flicky");
        JSValue values[] = {NewText(brain, settings), NewText(brain, learned), NewText(brain, locale)};
        JSValue started = Call(brain, "start", 3, values);
        hasFailed = JS_IsException(started);
        JS_FreeValue(brain->context, started);
    }
    JS_FreeValue(brain->context, loaded);
    JS_FreeValue(brain->context, global);
    if (hasFailed) {
        Destroy(brain);
        return 0;
    }
    return reinterpret_cast<jlong>(brain);
}

extern "C" JNIEXPORT jbyteArray JNICALL Java_app_flicky_keyboard_Brain_call(JNIEnv *env, jobject, jlong handle, jbyteArray name,
                                                                            jbyteArray arguments) {
    auto *brain = reinterpret_cast<Brain *>(handle);
    brain->env = env;
    JSValue values[] = {NewText(brain, name), NewText(brain, arguments)};
    JSValue result = Call(brain, "call", 2, values);
    std::string text;
    const bool hasText = JS_IsString(result) && ReadText(brain->context, result, text);
    JS_FreeValue(brain->context, result);
    return hasText ? ToJava(env, text) : nullptr;
}

extern "C" JNIEXPORT void JNICALL Java_app_flicky_keyboard_Brain_fire(JNIEnv *env, jobject, jlong handle, jint timer) {
    auto *brain = reinterpret_cast<Brain *>(handle);
    brain->env = env;
    JSValue values[] = {JS_NewInt32(brain->context, timer)};
    JS_FreeValue(brain->context, Call(brain, "fire", 1, values));
}

extern "C" JNIEXPORT void JNICALL Java_app_flicky_keyboard_Brain_destroy(JNIEnv *env, jobject, jlong handle) {
    auto *brain = reinterpret_cast<Brain *>(handle);
    brain->env = env;
    Destroy(brain);
}
