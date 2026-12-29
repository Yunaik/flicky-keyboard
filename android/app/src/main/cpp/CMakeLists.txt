cmake_minimum_required(VERSION 3.22)
project(flicky C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(quickjs
    URL https://github.com/quickjs-ng/quickjs/archive/refs/tags/v0.19.0.tar.gz
    URL_HASH SHA256=99e20b45dc75293abad3a795957de1a5302e16bdbc707c93550aaf20c9891baf)
set(QJS_ENABLE_INSTALL OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(quickjs)
# Typing in a debug build must feel like typing.
target_compile_options(qjs PRIVATE -O2)

set(REPOSITORY ${CMAKE_CURRENT_SOURCE_DIR}/../../../../..)
add_library(flicky_ffi STATIC IMPORTED)
set_target_properties(flicky_ffi PROPERTIES
    IMPORTED_LOCATION ${REPOSITORY}/native/android/${ANDROID_ABI}/libflicky_ffi.a
    INTERFACE_INCLUDE_DIRECTORIES ${REPOSITORY}/ios/FlickyFFI)

add_library(flicky SHARED brain.cpp)
target_compile_options(flicky PRIVATE -Wall -Wextra -Werror)
# Phones with memory pages of 16 KB need this.
target_link_options(flicky PRIVATE -Wl,-z,max-page-size=16384)
target_link_libraries(flicky PRIVATE qjs flicky_ffi)
