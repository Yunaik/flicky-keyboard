cmake_minimum_required(VERSION 3.5.0)
project(flicky CXX)

set(CMAKE_CXX_STANDARD 17)
# scripts/build-native.sh writes this library.
add_library(flicky_engine STATIC IMPORTED)
set_target_properties(flicky_engine PROPERTIES IMPORTED_LOCATION
  ${CMAKE_CURRENT_SOURCE_DIR}/../../../../native/${OHOS_ARCH}/libflicky_ffi.a)
add_library(flicky SHARED flicky.cpp)
target_link_libraries(flicky PUBLIC flicky_engine libace_napi.z.so unwind)
