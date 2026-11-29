package com.bodega95.backend.user.controller;

import com.bodega95.backend.security.util.SecurityUtils;
import com.bodega95.backend.user.dto.requests.ResetPasswordRequest;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.bodega95.backend.user.dto.requests.UpdateUserRequest;
import com.bodega95.backend.user.dto.requests.UserRequest;
import com.bodega95.backend.user.dto.response.UserResponse;
import com.bodega95.backend.user.service.UserService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
public class UserController {

        private final UserService userService;

        @PostMapping
        public ResponseEntity<UserResponse> create(
                        @Valid @RequestBody UserRequest request) {

                UserResponse response = userService.create(request);

                return ResponseEntity
                                .status(HttpStatus.CREATED)
                                .body(response);
        }

        @GetMapping("/{id}")
        public ResponseEntity<UserResponse> findById(
                        @PathVariable UUID id) {

                return ResponseEntity.ok(
                                userService.findById(id));
        }

        @PutMapping("/{id}")
        public ResponseEntity<UserResponse> update(
                        @PathVariable UUID id,
                        @Valid @RequestBody UpdateUserRequest request) {

                return ResponseEntity.ok(
                                userService.update(
                                                id,
                                                request,
                                                SecurityUtils.currentUsername().orElse(null)));
        }

        /** El administrador asigna una contraseña nueva (por ejemplo, si la olvidó). */
        @PatchMapping("/{id}/reset-password")
        public ResponseEntity<Void> resetPassword(
                        @PathVariable UUID id,
                        @Valid @RequestBody ResetPasswordRequest request) {
                userService.resetPassword(id, request);
                return ResponseEntity.noContent().build();
        }

        @DeleteMapping("/{id}")
        public ResponseEntity<Void> delete(
                        @PathVariable UUID id) {

                userService.delete(id);

                return ResponseEntity.noContent().build();
        }

        @GetMapping
        public ResponseEntity<List<UserResponse>> findAll() {

                return ResponseEntity.ok(
                                userService.findAll());
        }

        @PatchMapping("/{id}/promote")
        public ResponseEntity<UserResponse> promoteToAdmin(
                        @PathVariable UUID id) {

                return ResponseEntity.ok(
                                userService.promoteToAdmin(id));
        }
}